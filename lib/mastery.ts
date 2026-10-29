/**
 * Mastery 算法：根据学生的作答记录，估计每个 topic 的掌握程度。
 *
 * 设计原则：简单、可解释、不依赖网络。每个分数都能从作答记录手算出来。
 *
 *   mastery = recentWeight × 近期正确率 + (1 − recentWeight) × 整体正确率
 *
 * - 整体正确率：该 topic 所有作答的正确率
 * - 近期正确率：该 topic 最近 recentWindow 道题的正确率（反映最近是否进步或退步）
 * - 作答题数不足 minAnswers 时，只给“暂定倾向”，不判定 Weak / Mastered
 *
 * 下面的参数是初始设计值，不是经过实验校准的结论，报告里应当这样说明。
 */

export type AnswerRecord = {
  topicName: string | null;
  isCorrect: boolean;
  answeredAt: string; // ISO 时间
};

export type MasteryStatus = "weak" | "learning" | "mastered" | "insufficient_data";
export type Tendency = "weak" | "learning" | "mastered";

export type MasteryOptions = {
  recentWindow: number; // 近期正确率统计最近几道题
  recentWeight: number; // 近期正确率在 mastery 中的权重（0 到 1）
  minAnswers: number; // 至少答多少题才给出正式判定
  weakBelow: number; // mastery 低于此值为 Weak
  masteredFrom: number; // mastery 达到此值为 Mastered
};

export const DEFAULT_MASTERY_OPTIONS: MasteryOptions = {
  recentWindow: 5,
  recentWeight: 0.6,
  minAnswers: 3,
  weakBelow: 0.5,
  masteredFrom: 0.75,
};

export const UNASSIGNED_TOPIC = "Unassigned";

export type TopicMastery = {
  topic: string;
  answered: number;
  correct: number;
  overallAccuracy: number; // 0 到 1
  recentAnswered: number;
  recentCorrect: number;
  recentAccuracy: number; // 0 到 1
  mastery: number; // 0 到 1，保留 3 位小数
  status: MasteryStatus; // 数据不足时为 insufficient_data
  tendency: Tendency; // 即使数据不足也给出的倾向，用 mastery 和阈值直接得出
  lastAnsweredAt: string;
  explanation: string;
};

const round3 = (value: number) => Math.round(value * 1000) / 1000;
const percent = (value: number) => `${Math.round(value * 100)}%`;

export function tendencyOf(mastery: number, options: MasteryOptions): Tendency {
  if (mastery < options.weakBelow) return "weak";
  if (mastery < options.masteredFrom) return "learning";
  return "mastered";
}

/** 计算每个 topic 的 mastery。输入顺序不重要，会按作答时间排序。 */
export function computeMastery(
  answers: AnswerRecord[],
  overrides: Partial<MasteryOptions> = {}
): TopicMastery[] {
  const options = { ...DEFAULT_MASTERY_OPTIONS, ...overrides };

  // 按 topic 分组；没有 topic 的记录归入 Unassigned
  const groups = new Map<string, { isCorrect: boolean; answeredAt: string; order: number }[]>();

  answers.forEach((answer, order) => {
    const topic = answer.topicName?.trim() || UNASSIGNED_TOPIC;
    const list = groups.get(topic) ?? [];
    list.push({ isCorrect: answer.isCorrect, answeredAt: answer.answeredAt, order });
    groups.set(topic, list);
  });

  const results: TopicMastery[] = [];

  for (const [topic, list] of groups) {
    // 先按时间，时间相同（同一次作答）时保持输入顺序，保证结果稳定
    list.sort((a, b) => {
      const diff = Date.parse(a.answeredAt) - Date.parse(b.answeredAt);
      return diff !== 0 ? diff : a.order - b.order;
    });

    const answered = list.length;
    const correct = list.filter((a) => a.isCorrect).length;
    const overallAccuracy = correct / answered;

    const recent = list.slice(-options.recentWindow);
    const recentAnswered = recent.length;
    const recentCorrect = recent.filter((a) => a.isCorrect).length;
    const recentAccuracy = recentCorrect / recentAnswered;

    const mastery = round3(
      options.recentWeight * recentAccuracy + (1 - options.recentWeight) * overallAccuracy
    );

    const tendency = tendencyOf(mastery, options);
    const enoughData = answered >= options.minAnswers;

    let explanation =
      `${correct} of ${answered} correct overall (${percent(overallAccuracy)}); ` +
      `last ${recentAnswered}: ${recentCorrect}/${recentAnswered} (${percent(recentAccuracy)}). ` +
      `Mastery = ${options.recentWeight} × recent + ${round3(1 - options.recentWeight)} × overall = ${mastery.toFixed(2)}.`;

    if (!enoughData) {
      explanation += ` Only ${answered} ${answered === 1 ? "answer" : "answers"} so far; at least ${options.minAnswers} are needed for a reliable result.`;
    }

    results.push({
      topic,
      answered,
      correct,
      overallAccuracy: round3(overallAccuracy),
      recentAnswered,
      recentCorrect,
      recentAccuracy: round3(recentAccuracy),
      mastery,
      status: enoughData ? tendency : "insufficient_data",
      tendency,
      lastAnsweredAt: list[list.length - 1].answeredAt,
      explanation,
    });
  }

  return results.sort((a, b) => a.topic.localeCompare(b.topic));
}

export type ReviewPlan = {
  /** 数据足够、且需要复习的 topic：Weak 在前，其次 Learning；同级别内 mastery 低的在前 */
  review: TopicMastery[];
  /** 数据不足、但目前看起来偏弱的 topic：只是提示，需要多做几题才能确认 */
  tentative: TopicMastery[];
  mastered: TopicMastery[];
};

const byUrgency = (a: TopicMastery, b: TopicMastery) =>
  a.mastery - b.mastery || Date.parse(a.lastAnsweredAt) - Date.parse(b.lastAnsweredAt);

/** 把 topic 分成“需要复习 / 暂定需要练习 / 已掌握”。 */
export function buildReviewPlan(masteries: TopicMastery[]): ReviewPlan {
  const review = masteries
    .filter((m) => m.status === "weak" || m.status === "learning")
    .sort((a, b) => {
      const rank = (m: TopicMastery) => (m.status === "weak" ? 0 : 1);
      return rank(a) - rank(b) || byUrgency(a, b);
    });

  const tentative = masteries
    .filter((m) => m.status === "insufficient_data" && m.tendency !== "mastered")
    .sort(byUrgency);

  const mastered = masteries.filter((m) => m.status === "mastered").sort(byUrgency);

  return { review, tentative, mastered };
}

export type AttemptSummary = {
  attemptId: string;
  completedAt: string; // 该次作答中最晚的作答时间
  correct: number;
  total: number;
  scorePercent: number; // 百分制，保留一位小数
};

/** 按“每次作答”汇总正确率，用于画趋势图。结果按时间从早到晚排列。 */
export function summarizeAttempts(
  answers: { attemptId: string; isCorrect: boolean; answeredAt: string }[]
): AttemptSummary[] {
  const groups = new Map<string, { correct: number; total: number; completedAt: string }>();

  for (const answer of answers) {
    const group = groups.get(answer.attemptId) ?? { correct: 0, total: 0, completedAt: answer.answeredAt };

    group.total += 1;
    if (answer.isCorrect) group.correct += 1;
    if (Date.parse(answer.answeredAt) > Date.parse(group.completedAt)) {
      group.completedAt = answer.answeredAt;
    }

    groups.set(answer.attemptId, group);
  }

  return [...groups.entries()]
    .map(([attemptId, g]) => ({
      attemptId,
      completedAt: g.completedAt,
      correct: g.correct,
      total: g.total,
      scorePercent: Math.round((g.correct / g.total) * 1000) / 10,
    }))
    .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt));
}
