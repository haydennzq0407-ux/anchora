import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { generateQuiz } from "@/lib/quiz";

export const maxDuration = 60;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_COUNT = 5;
const MAX_COUNT = 10;

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // 1. 登录检查
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return fail("Please log in before generating a quiz.", 401);
    }

    // 2. 读取参数：documentId 必填，count 可选（1–10，默认 5）
    const body = await request.json().catch(() => null);

    if (!body || typeof body.documentId !== "string" || !UUID_PATTERN.test(body.documentId)) {
      return fail("A valid documentId is required.", 400);
    }

    const count = Number.isInteger(body.count)
      ? Math.min(Math.max(body.count, 1), MAX_COUNT)
      : DEFAULT_COUNT;

    // 可选：只针对某个 topic 出题（"练习弱项"）
    let topicId: string | null = null;

    if (body.topicId !== undefined && body.topicId !== null) {
      if (typeof body.topicId !== "string" || !UUID_PATTERN.test(body.topicId)) {
        return fail("topicId must be a valid id.", 400);
      }

      topicId = body.topicId;
    }

    // 3. 确认文档属于当前用户，并且已处理完成
    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("id, title, file_name, processing_status")
      .eq("id", body.documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (documentError) {
      console.error("Document query failed:", documentError);
      return fail("Unable to retrieve the document.", 500);
    }

    if (!document) {
      return fail("Document not found or access denied.", 404);
    }

    if (document.processing_status !== "processed") {
      return fail("This document has not finished processing.", 400);
    }

    // 4. 读取 topic 名称和 chunk（指定了 topicId 时只取该 topic 的 chunk）
    const { data: topics, error: topicsError } = await supabase
      .from("topics")
      .select("id, name")
      .eq("document_id", document.id);

    if (topicsError) {
      console.error("Topic query failed:", topicsError);
      return fail("Unable to retrieve document topics.", 500);
    }

    const topicNames = new Map<string, string>(
      (topics ?? []).map((t: { id: string; name: string }) => [t.id, t.name])
    );

    if (topicId && !topicNames.has(topicId)) {
      return fail("Topic not found for this document.", 404);
    }

    let chunkQuery = supabase
      .from("document_chunks")
      .select("id, content, page_number, topic_id")
      .eq("document_id", document.id);

    if (topicId) {
      chunkQuery = chunkQuery.eq("topic_id", topicId);
    }

    const { data: chunks, error: chunksError } = await chunkQuery.order("chunk_index", {
      ascending: true,
    });

    if (chunksError) {
      console.error("Chunk query failed:", chunksError);
      return fail("Unable to retrieve document content.", 500);
    }

    if (!chunks || chunks.length === 0) {
      return fail(topicId ? "There is no content for this topic." : "No document content was found.", 400);
    }

    // 5. 生成题目（可能少于 count）
    const { questions, stats } = await generateQuiz({
      chunks,
      topicNames,
      count,
      model: process.env.QUIZ_MODEL || undefined,
      verifyAnswers: process.env.QUIZ_VERIFY_ANSWERS === "true",
      concurrency: Number(process.env.QUIZ_CONCURRENCY) || 2,
      budgetMs: Number(process.env.QUIZ_TIME_BUDGET_MS) || 50_000,
    });

    console.log("[quiz] generation finished:", stats);

    if (questions.length === 0) {
      return fail("The AI could not produce a valid question. Please try again.", 502);
    }

    // 6. 保存 quiz 和题目
    const { data: quiz, error: quizError } = await supabase
      .from("quizzes")
      .insert({
        user_id: user.id,
        document_id: document.id,
        title: `${document.title || document.file_name} quiz${topicId ? `: ${topicNames.get(topicId)}` : ""}`,
        requested_count: count,
      })
      .select("id")
      .single();

    if (quizError || !quiz) {
      console.error("Insert quiz failed:", quizError);
      return fail("Failed to save the quiz.", 500);
    }

    const { data: saved, error: questionsError } = await supabase
      .from("questions")
      .insert(
        questions.map((q, index) => ({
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
      .select("id, position");

    if (questionsError || !saved) {
      console.error("Insert questions failed:", questionsError);
      // 题目没存成功，把空的 quiz 也删掉，避免留下残缺数据
      await supabase.from("quizzes").delete().eq("id", quiz.id);
      return fail("Failed to save the quiz questions.", 500);
    }

    const idByPosition = new Map<number, string>(
      saved.map((row: { id: string; position: number }) => [row.position, row.id])
    );

    // 7. 返回给前端：默认不带答案（答题后由提交接口判分）。
    //    仅在开发环境、且 URL 带 ?reveal=1 时返回答案，方便你人工检查题目质量。
    const reveal =
      process.env.NODE_ENV !== "production" &&
      new URL(request.url).searchParams.get("reveal") === "1";

    return NextResponse.json({
      success: true,
      quiz: {
        id: quiz.id,
        document_id: document.id,
        requested: count,
        returned: questions.length,
        focus_topic: topicId ? (topicNames.get(topicId) ?? null) : null,
        questions: questions.map((q, index) => ({
          id: idByPosition.get(index + 1),
          position: index + 1,
          topic: q.topic_name,
          question: q.question,
          options: q.options,
          source_page_number: q.source_page_number,
          ...(reveal
            ? {
                correct_answer: q.correct_answer,
                explanation: q.explanation,
                evidence_quote: q.evidence_quote,
              }
            : {}),
        })),
      },
      ...(reveal ? { stats } : {}),
    });
  } catch (error) {
    console.error("Quiz generation API error:", error);
    return fail("An unexpected error occurred while generating the quiz.", 500);
  }
}
