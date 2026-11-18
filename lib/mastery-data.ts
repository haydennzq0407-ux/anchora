import {
  DEFAULT_MASTERY_OPTIONS,
  buildReviewPlan,
  computeMastery,
  summarizeAttempts,
  type AttemptSummary,
  type MasteryOptions,
  type TopicMastery,
} from "@/lib/mastery"; // 从掌握度模块导入默认参数、算法、相关类型；@/是项目路径别名。
import type { SupabaseClient } from "@supabase/supabase-js"; // 只导入数据库客户端类型。

// API route and chat both pass the authenticated Supabase client.
type Db = Pick<SupabaseClient, "from">; // 仅保留SupabaseClient的from查询方法类型。

// Supabase 一次最多返回约 1000 行；超过时取最新的 1000 条作答
const MAX_ANSWERS = 1000; // 单次查询最多读取的答题记录数。
// 最多返回多少次作答用于趋势图
const MAX_HISTORY = 30; // 历史趋势最多保留30次。

export type DecoratedTopic = TopicMastery & { topicId: string | null; current: boolean }; // &合并类型；增加可空topicId和是否当前主题的标记。

export type MasteryPayload = { // 定义API/聊天可消费的完整掌握度结果。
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
export class MasteryDataError extends Error {} // 自定义错误类继承Error，用于区分掌握度数据读取失败。

/**
 * 读取一份文档的掌握程度。调用方必须已经确认这份文档属于 userId。
 * 学生报告为“答案有误”的题不计入。
 */
export async function loadMastery(db: Db, userId: string, documentId: string): Promise<MasteryPayload> { // 异步加载函数；输入DB、用户和文档ID；返回MasteryPayload。
  // 文档当前的 topic（用来给每个 topic 配上 id，并找出还没练习过的 topic）
  const { data: topics, error: topicsError } = await db.from("topics").select("id, name").eq("document_id", documentId); // 查询主题表的id/name并按document_id筛选；解构并重命名响应字段。

  if (topicsError) { // 查询失败则进入错误分支。
    console.error("Topic query failed:", topicsError);
    throw new MasteryDataError("Unable to retrieve topics."); // 抛出可辨认的自定义错误。
  }

  // 这份文档的所有作答，取最新的 MAX_ANSWERS 条
  const { data: answers, error: answersError } = await db // 查询答题表；链式调用分行书写。
    .from("quiz_answers")
    .select("attempt_id, question_id, topic_name, is_correct, answered_at")
    .eq("user_id", userId)
    .eq("document_id", documentId)
    .order("answered_at", { ascending: false }) // 按时间降序，先取得最新记录。
    .limit(MAX_ANSWERS); // 限制最多MAX_ANSWERS行。

  if (answersError) { // 答题查询错误分支。
    console.error("Answers query failed:", answersError);
    throw new MasteryDataError("Unable to retrieve your answers."); // 以自定义错误通知调用方。
  }

  // 学生报告为“答案有误”的题：这些题可能本身就是错的，不应拉低 mastery
  const { data: reports, error: reportsError } = await db // 查询用户报告的问题。
    .from("question_reports")
    .select("question_id")
    .eq("user_id", userId)
    .eq("reason", "wrong_answer")
    .limit(MAX_ANSWERS); // 限制报告记录数量。

  if (reportsError) { // 报告查询错误分支。
    console.error("Reports query failed:", reportsError);
    throw new MasteryDataError("Unable to retrieve your reports."); // 抛出读取报告失败的消息。
  }

  const reportedQuestionIds = new Set<string>((reports ?? []).map((r: { question_id: string }) => r.question_id)); // ??为空时用空数组；map提取ID；Set去重并快速查找。

  const fetched: {
    attempt_id: string;
    question_id: string;
    topic_name: string | null;
    is_correct: boolean;
    answered_at: string;
  }[] = answers ?? []; // 类型声明为行数组；空响应回退为空数组。

  const rows = fetched.filter((row) => !reportedQuestionIds.has(row.question_id)); // 排除已报告为错题本身有误的问题；!表示未包含。

  const masteries = computeMastery( // 调用纯计算函数；将数据库字段转换成算法所需字段。
    rows.map((row) => ({ topicName: row.topic_name, isCorrect: row.is_correct, answeredAt: row.answered_at }))
  );

  const plan = buildReviewPlan(masteries); // 根据掌握度分类为复习、暂定和已掌握。
  const currentTopics: { id: string; name: string }[] = topics ?? []; // 主题行数组；无查询结果则为空。

  // topic 名称 -> id（只包含文档当前的 topic）。
  // 重新处理文档后旧 topic 会消失，旧作答记录里的名字就不再对应任何 topic（current 为 false）。
  const idByName = new Map<string, string>(currentTopics.map((t) => [t.name.trim(), t.id])); // Map把去空白主题名映射到数据库ID；[key,value]构成条目。

  const decorate = (m: TopicMastery): DecoratedTopic => ({ // 箭头函数把算法主题补充数据库关联信息；括号包对象返回值。
    ...m,
    topicId: idByName.get(m.topic) ?? null, // 找到当前ID；找不到时为空。
    current: idByName.has(m.topic), // has判断当前主题映射是否存在。
  });

  const practisedNames = new Set(masteries.map((m) => m.topic)); // 已练习主题名集合。
  const answered = rows.length; // 有效答题总数。
  const correct = rows.filter((row) => row.is_correct).length; // 筛选正确回答并计算数量。

  return {
    documentId,
    totals: {
      answered,
      correct,
      accuracy: answered > 0 ? Math.round((correct / answered) * 1000) / 1000 : null, // 有答题时计算比例并保留三位小数，否则null。
      truncated: fetched.length >= MAX_ANSWERS, // 读满上限时标记可能还有更早记录未读取。
      excludedReported: fetched.length - rows.length, // 被报告排除的答题行数。
    },
    topics: masteries.map(decorate), // 给所有主题加上当前ID信息。
    review: plan.review.map(decorate), // 装饰需要复习列表。
    tentative: plan.tentative.map(decorate), // 装饰暂定列表。
    mastered: plan.mastered.map(decorate), // 装饰已掌握列表。
    notPractised: currentTopics
      .filter((t) => !practisedNames.has(t.name.trim())) // 找出尚未练习的当前主题。
      .map((t) => ({ topic: t.name, topicId: t.id })), // 映射为主题名称和ID对象。
    history: summarizeAttempts(
      rows.map((row) => ({ attemptId: row.attempt_id, isCorrect: row.is_correct, answeredAt: row.answered_at }))
    ).slice(-MAX_HISTORY), // summarizeAttempts汇总记录；slice(-n)保留末尾最新n次。
    parameters: DEFAULT_MASTERY_OPTIONS,
  };
} // 结束数据加载函数。
