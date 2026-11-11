import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import {
  GradingError,
  SubmitSchema,
  gradeAnswers,
  resolveStartedAt,
  scorePercent,
  type GradableQuestion,
} from "@/lib/grading";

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
      return fail("Please log in first.", 401);
    }

    // 2. 校验请求格式
    const body = await request.json().catch(() => null);
    const parsed = SubmitSchema.safeParse(body);

    if (!parsed.success) {
      return fail("Invalid submission. Provide a quizId and an answer (A–D) for each question.", 400);
    }

    const { quizId, answers, startedAt: rawStartedAt } = parsed.data;

    // 3. 确认 quiz 属于当前用户
    const { data: quiz, error: quizError } = await supabase
      .from("quizzes")
      .select("id, document_id")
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

    // 4. 读取题目和正确答案（只在服务端用来判分）
    const { data: rows, error: questionsError } = await supabase
      .from("questions")
      .select("id, position, topic_id, topic_name, correct_answer, explanation, evidence_quote, source_chunk_id")
      .eq("quiz_id", quiz.id);

    if (questionsError || !rows || rows.length === 0) {
      console.error("Questions query failed:", questionsError);
      return fail("Unable to retrieve the quiz questions.", 500);
    }

    // 5. 查题目来源页码（非关键信息，查不到就留空）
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

    const questions: GradableQuestion[] = rows.map(
      (row: Omit<GradableQuestion, "source_page_number"> & { source_chunk_id: string | null }) => ({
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

    // 6. 判分
    let graded;

    try {
      graded = gradeAnswers(questions, answers);
    } catch (error) {
      if (error instanceof GradingError) {
        return fail(error.message, 400);
      }
      throw error;
    }

    // 7. 保存作答记录（mastery 算法之后就基于这些记录计算）
    const completedAt = new Date();
    const startedAt = resolveStartedAt(rawStartedAt, completedAt);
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
        document_id: quiz.document_id,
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
      // 避免留下"有总分却没有明细"的残缺记录
      await supabase.from("quiz_attempts").delete().eq("id", attempt.id);
      return fail("Failed to save your answers.", 500);
    }

    // 8. 返回结果：此时才公开正确答案、解析和引用原文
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
    console.error("Quiz submit error:", error);
    return fail("An unexpected error occurred while submitting your answers.", 500);
  }
}
