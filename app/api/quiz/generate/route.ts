import { NextResponse } from "next/server"; // 导入JSON响应工具。

import { createClient } from "@/lib/supabase/server"; // 创建服务端数据库客户端。
import { fail, isUuid } from "@/lib/api"; // 导入错误响应及UUID校验。
import { generateQuiz } from "@/lib/quiz"; // 导入出题生成主函数。

export const maxDuration = 60; // Next平台允许此Route最长运行秒数。

const DEFAULT_COUNT = 5; // 未指定时默认生成题数。
const MAX_COUNT = 10; // 题目数量上限。

export async function POST(request: Request) { // 导出处理POST出题请求的异步函数。
  try { // 捕获请求处理异常。
    const supabase = await createClient(); // 创建Supabase客户端。

    // 1. 登录检查
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(); // 获取登录用户及身份错误。

    if (authError || !user) { // 未登录时返回401。
      return fail("Please log in before generating a quiz.", 401);
    }

    // 2. 读取参数：documentId 必填，count 可选（1–10，默认 5）
    const body = await request.json().catch(() => null); // 解析JSON请求体；失败时设为null。

    if (!body || typeof body.documentId !== "string" || !isUuid(body.documentId)) { // 检查请求对象及documentId字符串UUID。
      return fail("A valid documentId is required.", 400);
    }

    const count = Number.isInteger(body.count) // 仅接受整数；三元表达式决定限制范围或默认值。
      ? Math.min(Math.max(body.count, 1), MAX_COUNT)
      : DEFAULT_COUNT;

    // 可选：只针对某个 topic 出题（"练习弱项"）
    let topicId: string | null = null; // 可选主题ID；null表示整份文档。

    if (body.topicId !== undefined && body.topicId !== null) { // 只在传入非空topicId时验证。
      if (typeof body.topicId !== "string" || !isUuid(body.topicId)) { // 主题ID必须是UUID字符串。
        return fail("topicId must be a valid id.", 400);
      }

      topicId = body.topicId; // 保存已验证主题ID。
    }

    // 3. 确认文档属于当前用户，并且已处理完成
    const { data: document, error: documentError } = await supabase // 查询文档并限制为当前用户。
      .from("documents")
      .select("id, title, file_name, processing_status")
      .eq("id", body.documentId)
      .eq("user_id", user.id)
      .maybeSingle(); // 没有匹配行时得到null。

    if (documentError) { // 数据库查询错误时返回500。
      console.error("Document query failed:", documentError);
      return fail("Unable to retrieve the document.", 500);
    }

    if (!document) { // 文档不存在或无权限时返回404。
      return fail("Document not found or access denied.", 404);
    }

    if (document.processing_status !== "processed") { // 仅允许处理完成的文档出题。
      return fail("This document has not finished processing.", 400);
    }

    // 4. 读取 topic 名称和 chunk（指定了 topicId 时只取该 topic 的 chunk）
    const { data: topics, error: topicsError } = await supabase // 查询该文档全部主题名称。
      .from("topics")
      .select("id, name")
      .eq("document_id", document.id);

    if (topicsError) { // 主题查询失败时返回500。
      console.error("Topic query failed:", topicsError);
      return fail("Unable to retrieve document topics.", 500);
    }

    const topicNames = new Map<string, string>( // 创建主题ID到名称的Map。
      (topics ?? []).map((t: { id: string; name: string }) => [t.id, t.name])
    );

    if (topicId && !topicNames.has(topicId)) { // 指定主题必须属于当前文档。
      return fail("Topic not found for this document.", 404);
    }

    let chunkQuery = supabase // 建立文档块查询；let允许之后追加筛选条件。
      .from("document_chunks")
      .select("id, content, page_number, topic_id")
      .eq("document_id", document.id);

    if (topicId) { // 若指定主题则限制chunk来源。
      chunkQuery = chunkQuery.eq("topic_id", topicId); // 链式增加主题ID条件。
    }

    const { data: chunks, error: chunksError } = await chunkQuery.order("chunk_index", { // 读取按原文顺序排列的chunks。
      ascending: true,
    });

    if (chunksError) { // chunk读取失败时返回500。
      console.error("Chunk query failed:", chunksError);
      return fail("Unable to retrieve document content.", 500);
    }

    if (!chunks || chunks.length === 0) { // 没有可用文本块时返回400。
      return fail(topicId ? "There is no content for this topic." : "No document content was found.", 400);
    }

    // 5. 生成题目（可能少于 count）
    const { questions, stats } = await generateQuiz({ // 调模型生成题目并解构题目和统计。
      chunks,
      topicNames,
      count,
      model: process.env.QUIZ_MODEL || undefined, // 使用配置模型；未配置时交给默认选择。
      verifyAnswers: process.env.QUIZ_VERIFY_ANSWERS === "true",
      concurrency: Number(process.env.QUIZ_CONCURRENCY) || 2,
      budgetMs: Number(process.env.QUIZ_TIME_BUDGET_MS) || 50_000,
    });

    console.log("[quiz] generation finished:", stats);

    if (questions.length === 0) { // 一题都未通过质量检查时返回502。
      return fail("The AI could not produce a valid question. Please try again.", 502);
    }

    // 6. 保存 quiz 和题目
    const { data: quiz, error: quizError } = await supabase // 插入测验主记录。
      .from("quizzes")
      .insert({
        user_id: user.id,
        document_id: document.id,
        title: `${document.title || document.file_name} quiz${topicId ? `: ${topicNames.get(topicId)}` : ""}`, // 模板字符串拼接标题；无主题时省略后缀。
        requested_count: count,
      })
      .select("id") // 只返回新测验ID。
      .single(); // 要求恰好一条记录。

    if (quizError || !quiz) { // 写入失败时返回500。
      console.error("Insert quiz failed:", quizError);
      return fail("Failed to save the quiz.", 500);
    }

    const { data: saved, error: questionsError } = await supabase // 批量写入生成的题目。
      .from("questions")
      .insert(
        questions.map((q, index) => ({ // map把每题映射成数据库列对象；index为题目位置索引。
          quiz_id: quiz.id,
          user_id: user.id,
          topic_id: q.topic_id,
          topic_name: q.topic_name,
          source_chunk_id: q.source_chunk_id,
          position: index + 1,
          question: q.question,
          options: q.options,
          correct_answer: q.correct_answer,
          explanation: q.explanation,
          evidence_quote: q.evidence_quote,
        }))
      )
      .select("id, position"); // 返回数据库ID与位置以便关联。

    if (questionsError || !saved) { // 题目保存失败时回滚已创建测验。
      console.error("Insert questions failed:", questionsError);
      // 题目没存成功，把空的 quiz 也删掉，避免留下残缺数据
      await supabase.from("quizzes").delete().eq("id", quiz.id); // 删除空测验记录，避免残缺数据。
      return fail("Failed to save the quiz questions.", 500);
    }

    const idByPosition = new Map<number, string>( // 按题目位置建立位置到新题目ID的映射。
      saved.map((row: { id: string; position: number }) => [row.position, row.id])
    );

    // 7. 返回给前端：默认不带答案（答题后由提交接口判分）。
    //    仅在开发环境、且 URL 带 ?reveal=1 时返回答案，方便你人工检查题目质量。
    const reveal = // 仅开发环境且URL带reveal=1时公开答案。
      process.env.NODE_ENV !== "production" &&
      new URL(request.url).searchParams.get("reveal") === "1";

    return NextResponse.json({ // 构造成功响应。
      success: true,
      quiz: {
        id: quiz.id,
        document_id: document.id,
        requested: count,
        returned: questions.length,
        focus_topic: topicId ? (topicNames.get(topicId) ?? null) : null, // 有主题ID时取名称，否则null。
        questions: questions.map((q, index) => ({ // 将已生成题目映射成前端格式。
          id: idByPosition.get(index + 1),
          position: index + 1,
          topic: q.topic_name,
          question: q.question,
          options: q.options,
          source_page_number: q.source_page_number,
          ...(reveal // 条件展开：仅开发调试模式加入正确答案、解释和证据。
            ? {
                correct_answer: q.correct_answer,
                explanation: q.explanation,
                evidence_quote: q.evidence_quote,
              }
            : {}),
        })),
      },
      ...(reveal ? { stats } : {}), // 同条件下才附带调试统计。
    });
  } catch (error) { // 捕获出题接口意外错误。
    console.error("Quiz generation API error:", error);
    return fail("An unexpected error occurred while generating the quiz.", 500);
  }
}
