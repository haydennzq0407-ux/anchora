import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_MASTERY_OPTIONS,
  buildReviewPlan,
  computeMastery,
  summarizeAttempts,
  type TopicMastery,
} from "@/lib/mastery";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Supabase 一次最多返回约 1000 行；超过时取最新的 1000 条作答
const MAX_ANSWERS = 1000;

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// 最多返回多少次作答用于趋势图
const MAX_HISTORY = 30;

// 某份文档里每个 topic 的掌握程度：GET /api/mastery?documentId=...
export async function GET(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return fail("Please log in first.", 401);
    }

    const documentId = new URL(request.url).searchParams.get("documentId");

    if (!documentId || !UUID_PATTERN.test(documentId)) {
      return fail("A valid documentId is required.", 400);
    }

    // 确认文档属于当前用户
    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("id, title, file_name")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (documentError) {
      console.error("Document query failed:", documentError);
      return fail("Unable to retrieve the document.", 500);
    }

    if (!document) {
      return fail("Document not found.", 404);
    }

    // 文档当前的 topic（用来给每个 topic 配上 id，并找出还没练习过的 topic）
    const { data: topics, error: topicsError } = await supabase
      .from("topics")
      .select("id, name")
      .eq("document_id", document.id);

    if (topicsError) {
      console.error("Topic query failed:", topicsError);
      return fail("Unable to retrieve topics.", 500);
    }

    // 这份文档的所有作答，取最新的 MAX_ANSWERS 条
    const { data: answers, error: answersError } = await supabase
      .from("quiz_answers")
      .select("attempt_id, question_id, topic_name, is_correct, answered_at")
      .eq("user_id", user.id)
      .eq("document_id", document.id)
      .order("answered_at", { ascending: false })
      .limit(MAX_ANSWERS);

    if (answersError) {
      console.error("Answers query failed:", answersError);
      return fail("Unable to retrieve your answers.", 500);
    }

    // 学生报告为“答案有误”的题：这些题可能本身就是错的，不应拉低 mastery
    const { data: reports, error: reportsError } = await supabase
      .from("question_reports")
      .select("question_id")
      .eq("user_id", user.id)
      .eq("reason", "wrong_answer")
      .limit(MAX_ANSWERS);

    if (reportsError) {
      console.error("Reports query failed:", reportsError);
      return fail("Unable to retrieve your reports.", 500);
    }

    const reportedQuestionIds = new Set<string>(
      (reports ?? []).map((r: { question_id: string }) => r.question_id)
    );

    const fetched: {
      attempt_id: string;
      question_id: string;
      topic_name: string | null;
      is_correct: boolean;
      answered_at: string;
    }[] = answers ?? [];

    const rows = fetched.filter((row) => !reportedQuestionIds.has(row.question_id));
    const excludedReported = fetched.length - rows.length;

    const masteries = computeMastery(
      rows.map((row) => ({
        topicName: row.topic_name,
        isCorrect: row.is_correct,
        answeredAt: row.answered_at,
      }))
    );

    const plan = buildReviewPlan(masteries);

    // topic 名称 -> id（只包含文档当前的 topic）。
    // 重新处理文档后旧 topic 会消失，旧作答记录里的名字就不再对应任何 topic（current 为 false）。
    const idByName = new Map<string, string>(
      (topics ?? []).map((t: { id: string; name: string }) => [t.name.trim(), t.id])
    );

    const decorate = (m: TopicMastery) => ({
      ...m,
      topicId: idByName.get(m.topic) ?? null,
      current: idByName.has(m.topic),
    });

    const practisedNames = new Set(masteries.map((m) => m.topic));

    const notPractised = (topics ?? [])
      .filter((t: { id: string; name: string }) => !practisedNames.has(t.name.trim()))
      .map((t: { id: string; name: string }) => ({ topic: t.name, topicId: t.id }));

    const answered = rows.length;
    const correct = rows.filter((row) => row.is_correct).length;

    const history = summarizeAttempts(
      rows.map((row) => ({
        attemptId: row.attempt_id,
        isCorrect: row.is_correct,
        answeredAt: row.answered_at,
      }))
    ).slice(-MAX_HISTORY);

    return NextResponse.json({
      success: true,
      documentId: document.id,
      totals: {
        answered,
        correct,
        accuracy: answered > 0 ? Math.round((correct / answered) * 1000) / 1000 : null,
        truncated: fetched.length >= MAX_ANSWERS,
        excludedReported,
      },
      topics: masteries.map(decorate),
      review: plan.review.map(decorate),
      tentative: plan.tentative.map(decorate),
      mastered: plan.mastered.map(decorate),
      notPractised,
      history,
      parameters: DEFAULT_MASTERY_OPTIONS,
    });
  } catch (error) {
    console.error("Mastery API error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
