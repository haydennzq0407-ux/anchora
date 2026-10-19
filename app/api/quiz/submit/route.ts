// 用于生成 JSON HTTP 响应。
import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
// 判分 schema 与纯判分逻辑集中在 lib/grading.ts。
import {
  GradingError,
  SubmitSchema,
  gradeAnswers,
  resolveStartedAt,
  scorePercent,
  type GradableQuestion,
} from "@/lib/grading";

// 统一错误响应格式，避免每个分支重复组装 JSON。
function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

export async function POST(request: Request) {
  try {
    // 使用当前请求会话创建服务端 Supabase 客户端。
    const supabase = await createClient();

    // 1. 验证当前用户，未登录则不能提交测验答案。
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return fail("Please log in first.", 401);
    }

    // 2. 解析并用 Zod schema 校验 quizId、开始时间和每道题的选项。
    const body = await request.json().catch(() => null);
    const parsed = SubmitSchema.safeParse(body);

    if (!parsed.success) {
      return fail("Invalid submission. Provide a quizId and an answer (A–D) for each question.", 400);
    }

    const { quizId, answers, startedAt: rawStartedAt } = parsed.data;

    // 3. 查询测验时同时检查 user_id，确保用户只能提交自己的测验。
    const { data: quiz, error: quizError } = await supabase
      .from("quizzes")
      .select("id")
      .eq("id", quizId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (quizError) {
      console.error("Quiz query failed:", quizError);
      return fail("Unable to retrieve the quiz.", 500);
    }

    if (!quiz) {
      return fail("Quiz not found.", 404);
    }

    // 4. 从数据库读取官方答案；正确答案只用于服务端判分，不相信前端上报正误。
    const { data: rows, error: questionsError } = await supabase
      .from("questions")
      .select("id, position, topic_id, topic_name, correct_answer, explanation, evidence_quote, source_chunk_id")
      .eq("quiz_id", quiz.id);

    if (questionsError || !rows || rows.length === 0) {
      console.error("Questions query failed:", questionsError);
      return fail("Unable to retrieve the quiz questions.", 500);
    }

    // 5. 根据题目的来源 chunk 查 PDF 页码；页码只用于结果展示，失败时允许留空。
    const chunkIds = rows
      .map((row: { source_chunk_id: string | null }) => row.source_chunk_id)
      .filter((id: string | null): id is string => Boolean(id));

    const pageByChunk = new Map<string, number | null>();

    if (chunkIds.length > 0) {
      const { data: chunkRows, error: chunkError } = await supabase
        .from("document_chunks")
        .select("id, page_number")
        .in("id", chunkIds);

      if (chunkError) {
        console.warn("Chunk page lookup failed (continuing without pages):", chunkError);
      }

      (chunkRows ?? []).forEach((c: { id: string; page_number: number | null }) =>
        pageByChunk.set(c.id, c.page_number)
      );
    }

    // 转换成判分函数所需的结构，并从 pageByChunk 补上来源页码。
    const questions: GradableQuestion[] = rows.map(
      (row: GradableQuestion & { source_chunk_id: string | null }) => ({
        id: row.id,
        position: row.position,
        topic_id: row.topic_id,
        topic_name: row.topic_name,
        correct_answer: row.correct_answer,
        explanation: row.explanation,
        evidence_quote: row.evidence_quote,
        source_page_number: row.source_chunk_id ? (pageByChunk.get(row.source_chunk_id) ?? null) : null,
      })
    );

    // 6. 判分：检查每题只答一次、答案属于本测验，并且所有题目都已作答。
    let graded;

    try {
      graded = gradeAnswers(questions, answers);
    } catch (error) {
      if (error instanceof GradingError) {
        return fail(error.message, 400);
      }
      throw error;
    }

    // 7. 保存一次测验尝试汇总，以及每道题的作答明细。
    const completedAt = new Date();
    // 客户端开始时间仅在合理范围内采用，否则使用服务器当前时间。
    const startedAt = resolveStartedAt(rawStartedAt, completedAt);
    // 把正确数换算成保留一位小数的百分比。
    const percent = scorePercent(graded.score, graded.total);

    const { data: attempt, error: attemptError } = await supabase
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

    if (attemptError || !attempt) {
      console.error("Insert attempt failed:", attemptError);
      return fail("Failed to save your attempt.", 500);
    }

    const { error: answersError } = await supabase.from("quiz_answers").insert(
      graded.results.map((r) => ({
        attempt_id: attempt.id,
        user_id: user.id,
        question_id: r.id,
        topic_id: r.topic_id,
        topic_name: r.topic_name,
        answer: r.selected_answer,
        is_correct: r.is_correct,
        answered_at: completedAt.toISOString(),
      }))
    );

    if (answersError) {
      console.error("Insert quiz answers failed:", answersError);
      // 明细保存失败时删除汇总记录，避免只留下总分却没有逐题结果。
      await supabase.from("quiz_attempts").delete().eq("id", attempt.id);
      return fail("Failed to save your answers.", 500);
    }

    // 8. 用户提交后才返回正确答案、解析和证据引用，用于查看测验反馈。
    return NextResponse.json({
      success: true,
      attemptId: attempt.id,
      correctAnswers: graded.score,
      totalQuestions: graded.total,
      scorePercent: percent,
      results: graded.results.map((r) => ({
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
  } catch (error) {
    // 记录内部详细错误，客户端只收到通用错误文案。
    console.error("Quiz submit error:", error);
    return fail("An unexpected error occurred while submitting your answers.", 500);
  }
}
