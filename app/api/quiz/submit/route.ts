import { NextResponse } from "next/server"; // 导入JSON响应类。

import { createClient } from "@/lib/supabase/server"; // 导入服务端数据库客户端工厂。
import { fail } from "@/lib/api"; // 导入统一错误响应函数。
import {
  GradingError,
  SubmitSchema,
  gradeAnswers,
  resolveStartedAt,
  scorePercent,
  type GradableQuestion,
} from "@/lib/grading"; // 导入提交校验、判分、时间处理函数和题目类型。

export async function POST(request: Request) { // 导出接收作答提交的POST接口。
  try { // 捕获请求处理异常。
    const supabase = await createClient(); // 创建Supabase客户端。

    // 1. 登录检查
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(); // 获取当前认证用户。

    if (authError || !user) { // 未登录时返回401。
      return fail("Please log in first.", 401);
    }

    // 2. 校验请求格式
    const body = await request.json().catch(() => null); // 解析JSON请求体；失败时null。
    const parsed = SubmitSchema.safeParse(body); // 用Zod安全校验字段形状。

    if (!parsed.success) { // 校验失败时返回400。
      return fail("Invalid submission. Provide a quizId and an answer (A–D) for each question.", 400);
    }

    const { quizId, answers, startedAt: rawStartedAt } = parsed.data; // 解构有效数据并重命名startedAt。

    // 3. 确认 quiz 属于当前用户
    const { data: quiz, error: quizError } = await supabase // 查询测验并限制当前用户。
      .from("quizzes")
      .select("id, document_id")
      .eq("id", quizId)
      .eq("user_id", user.id)
      .maybeSingle(); // 找不到时返回null。

    if (quizError) { // 查询异常返回500。
      console.error("Quiz query failed:", quizError);
      return fail("Unable to retrieve the quiz.", 500);
    }

    if (!quiz) { // 无测验记录返回404。
      return fail("Quiz not found.", 404);
    }

    // 4. 读取题目和正确答案（只在服务端用来判分）
    const { data: rows, error: questionsError } = await supabase // 服务端读取正确答案和判分所需字段。
      .from("questions")
      .select("id, position, topic_id, topic_name, correct_answer, explanation, evidence_quote, source_chunk_id")
      .eq("quiz_id", quiz.id);

    if (questionsError || !rows || rows.length === 0) { // 查询错误或无题目时返回500。
      console.error("Questions query failed:", questionsError);
      return fail("Unable to retrieve the quiz questions.", 500);
    }

    // 5. 查题目来源页码（非关键信息，查不到就留空）
    const chunkIds = rows // 提取每题来源chunk ID以查询页码。
      .map((row: { source_chunk_id: string | null }) => row.source_chunk_id) // map提取来源ID。
      .filter((id: string | null): id is string => Boolean(id)); // 类型守卫：剔除null并收窄为string。

    const pageByChunk = new Map<string, number | null>(); // chunk ID映射到来源页码。

    if (chunkIds.length > 0) { // 有来源ID时才查询页码。
      const { data: chunkRows, error: chunkError } = await supabase // 按ID列表查询页码。
        .from("document_chunks")
        .select("id, page_number")
        .in("id", chunkIds);

      if (chunkError) { // 页码是非关键数据，查询失败时只警告。
        console.warn("Chunk page lookup failed (continuing without pages):", chunkError);
      }

      (chunkRows ?? []).forEach((c: { id: string; page_number: number | null }) => // 空响应回退数组并逐项处理。
        pageByChunk.set(c.id, c.page_number)
      );
    }

    const questions: GradableQuestion[] = rows.map( // 将数据库行映射成判分函数使用的题目类型。
      (row: Omit<GradableQuestion, "source_page_number"> & { source_chunk_id: string | null }) => ({
        id: row.id,
        position: row.position,
        topic_id: row.topic_id,
        topic_name: row.topic_name,
        correct_answer: row.correct_answer,
        explanation: row.explanation,
        evidence_quote: row.evidence_quote,
        source_page_number: row.source_chunk_id ? (pageByChunk.get(row.source_chunk_id) ?? null) : null, // 有chunk时取页码；缺失时null。
      })
    );

    // 6. 判分
    let graded; // 保存判分结果；类型由赋值推导。

    try { // 调用纯判分函数。
      graded = gradeAnswers(questions, answers); // 根据服务端正确答案校验全部作答。
    } catch (error) { // 将业务判分错误转换为400响应。
      if (error instanceof GradingError) { // instanceof判断自定义错误类型。
        return fail(error.message, 400);
      }
      throw error;
    }

    // 7. 保存作答记录（mastery 算法之后就基于这些记录计算）
    const completedAt = new Date(); // 服务器当前时间作为完成时间。
    const startedAt = resolveStartedAt(rawStartedAt, completedAt); // 校验客户端开始时间，异常时回退服务器时间。
    const percent = scorePercent(graded.score, graded.total); // 计算百分制分数。

    const { data: attempt, error: attemptError } = await supabase // 插入一次测验尝试记录。
      .from("quiz_attempts")
      .insert({
        user_id: user.id,
        quiz_id: quiz.id,
        score: percent,
        correct_answers: graded.score,
        total_questions: graded.total,
        started_at: startedAt.toISOString(),
        completed_at: completedAt.toISOString(),
      })
      .select("id")
      .single();

    if (attemptError || !attempt) { // 写入失败时返回500。
      console.error("Insert attempt failed:", attemptError);
      return fail("Failed to save your attempt.", 500);
    }

    const { error: answersError } = await supabase.from("quiz_answers").insert( // 批量保存逐题作答记录。
      graded.results.map((r) => ({ // map将判分结果转换为数据库列。
        attempt_id: attempt.id,
        user_id: user.id,
        document_id: quiz.document_id,
        question_id: r.id,
        topic_id: r.topic_id,
        topic_name: r.topic_name,
        answer: r.selected_answer,
        is_correct: r.is_correct,
        answered_at: completedAt.toISOString(),
      }))
    );

    if (answersError) { // 明细保存失败时回滚总分记录。
      console.error("Insert quiz answers failed:", answersError);
      // 避免留下"有总分却没有明细"的残缺记录
      await supabase.from("quiz_attempts").delete().eq("id", attempt.id); // 删除刚插入的attempt，避免只留总分。
      return fail("Failed to save your answers.", 500);
    }

    // 8. 返回结果：此时才公开正确答案、解析和引用原文
    return NextResponse.json({ // 公开作答结果和正确答案的JSON响应。
      success: true,
      attemptId: attempt.id,
      correctAnswers: graded.score,
      totalQuestions: graded.total,
      scorePercent: percent,
      results: graded.results.map((r) => ({ // 把内部字段映射为前端驼峰命名。
        questionId: r.id,
        position: r.position,
        topic: r.topic_name,
        selectedAnswer: r.selected_answer,
        correctAnswer: r.correct_answer,
        isCorrect: r.is_correct,
        explanation: r.explanation,
        evidenceQuote: r.evidence_quote,
        sourcePageNumber: r.source_page_number,
      })),
    });
  } catch (error) { // 捕获未处理异常。
    console.error("Quiz submit error:", error);
    return fail("An unexpected error occurred while submitting your answers.", 500);
  }
}
