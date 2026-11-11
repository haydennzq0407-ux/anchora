import {
  DEFAULT_MASTERY_OPTIONS,
  buildReviewPlan,
  computeMastery,
  summarizeAttempts,
  type AttemptSummary,
  type MasteryOptions,
  type TopicMastery,
} from "@/lib/mastery";
import type { SupabaseClient } from "@supabase/supabase-js";

// API route and chat both pass the authenticated Supabase client.
type Db = Pick<SupabaseClient, "from">;

// Supabase 一次最多返回约 1000 行；超过时取最新的 1000 条作答
const MAX_ANSWERS = 1000;
// 最多返回多少次作答用于趋势图
const MAX_HISTORY = 30;

export type DecoratedTopic = TopicMastery & { topicId: string | null; current: boolean };

export type MasteryPayload = {
  documentId: string;
  totals: {
    answered: number;
    correct: number;
    accuracy: number | null;
    truncated: boolean;
    excludedReported: number;
  };
  topics: DecoratedTopic[];
  review: DecoratedTopic[];
  tentative: DecoratedTopic[];
  mastered: DecoratedTopic[];
  notPractised: { topic: string; topicId: string }[];
  history: AttemptSummary[];
  parameters: MasteryOptions;
};

/** 查询失败。消息可以直接显示给用户，详细原因只写在服务器日志里。 */
export class MasteryDataError extends Error {}

/**
 * 读取一份文档的掌握程度。调用方必须已经确认这份文档属于 userId。
 * 学生报告为“答案有误”的题不计入。
 */
export async function loadMastery(db: Db, userId: string, documentId: string): Promise<MasteryPayload> {
  // 文档当前的 topic（用来给每个 topic 配上 id，并找出还没练习过的 topic）
  const { data: topics, error: topicsError } = await db.from("topics").select("id, name").eq("document_id", documentId);

  if (topicsError) {
    console.error("Topic query failed:", topicsError);
    throw new MasteryDataError("Unable to retrieve topics.");
  }

  // 这份文档的所有作答，取最新的 MAX_ANSWERS 条
  const { data: answers, error: answersError } = await db
    .from("quiz_answers")
    .select("attempt_id, question_id, topic_name, is_correct, answered_at")
    .eq("user_id", userId)
    .eq("document_id", documentId)
    .order("answered_at", { ascending: false })
    .limit(MAX_ANSWERS);

  if (answersError) {
    console.error("Answers query failed:", answersError);
    throw new MasteryDataError("Unable to retrieve your answers.");
  }

  // 学生报告为“答案有误”的题：这些题可能本身就是错的，不应拉低 mastery
  const { data: reports, error: reportsError } = await db
    .from("question_reports")
    .select("question_id")
    .eq("user_id", userId)
    .eq("reason", "wrong_answer")
    .limit(MAX_ANSWERS);

  if (reportsError) {
    console.error("Reports query failed:", reportsError);
    throw new MasteryDataError("Unable to retrieve your reports.");
  }

  const reportedQuestionIds = new Set<string>((reports ?? []).map((r: { question_id: string }) => r.question_id));

  const fetched: {
    attempt_id: string;
    question_id: string;
    topic_name: string | null;
    is_correct: boolean;
    answered_at: string;
  }[] = answers ?? [];

  const rows = fetched.filter((row) => !reportedQuestionIds.has(row.question_id));

  const masteries = computeMastery(
    rows.map((row) => ({ topicName: row.topic_name, isCorrect: row.is_correct, answeredAt: row.answered_at }))
  );

  const plan = buildReviewPlan(masteries);
  const currentTopics: { id: string; name: string }[] = topics ?? [];

  // topic 名称 -> id（只包含文档当前的 topic）。
  // 重新处理文档后旧 topic 会消失，旧作答记录里的名字就不再对应任何 topic（current 为 false）。
  const idByName = new Map<string, string>(currentTopics.map((t) => [t.name.trim(), t.id]));

  const decorate = (m: TopicMastery): DecoratedTopic => ({
    ...m,
    topicId: idByName.get(m.topic) ?? null,
    current: idByName.has(m.topic),
  });

  const practisedNames = new Set(masteries.map((m) => m.topic));
  const answered = rows.length;
  const correct = rows.filter((row) => row.is_correct).length;

  return {
    documentId,
    totals: {
      answered,
      correct,
      accuracy: answered > 0 ? Math.round((correct / answered) * 1000) / 1000 : null,
      truncated: fetched.length >= MAX_ANSWERS,
      excludedReported: fetched.length - rows.length,
    },
    topics: masteries.map(decorate),
    review: plan.review.map(decorate),
    tentative: plan.tentative.map(decorate),
    mastered: plan.mastered.map(decorate),
    notPractised: currentTopics
      .filter((t) => !practisedNames.has(t.name.trim()))
      .map((t) => ({ topic: t.name, topicId: t.id })),
    history: summarizeAttempts(
      rows.map((row) => ({ attemptId: row.attempt_id, isCorrect: row.is_correct, answeredAt: row.answered_at }))
    ).slice(-MAX_HISTORY),
    parameters: DEFAULT_MASTERY_OPTIONS,
  };
}
