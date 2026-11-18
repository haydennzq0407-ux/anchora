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

export type AnswerRecord = { // 定义单条作答记录的字段类型。
  topicName: string | null;
  isCorrect: boolean;
  answeredAt: string; // ISO 时间
};

export type MasteryStatus = "weak" | "learning" | "mastered" | "insufficient_data"; // 联合类型|表示只允许四个字符串之一。
export type Tendency = "weak" | "learning" | "mastered"; // 暂定倾向，不含数据不足状态。

export type MasteryOptions = { // 算法可调参数对象类型。
  recentWindow: number; // 近期正确率统计最近几道题
  recentWeight: number; // 近期正确率在 mastery 中的权重（0 到 1）
  minAnswers: number; // 至少答多少题才给出正式判定
  weakBelow: number; // mastery 低于此值为 Weak
  masteredFrom: number; // mastery 达到此值为 Mastered
};

export const DEFAULT_MASTERY_OPTIONS: MasteryOptions = { // 导出默认参数；冒号标注对象类型。
  recentWindow: 5,
  recentWeight: 0.6,
  minAnswers: 3,
  weakBelow: 0.5,
  masteredFrom: 0.75,
};

export const UNASSIGNED_TOPIC = "Unassigned"; // 没有主题名称时使用的兜底标签。

export type TopicMastery = { // 每个主题掌握度结果的数据结构。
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

const round3 = (value: number) => Math.round(value * 1000) / 1000; // 箭头函数；乘1000、四舍五入、再除1000以保留三位小数。
const percent = (value: number) => `${Math.round(value * 100)}%`; // 把0到1的小数换算成百分数并加%符号。

export function tendencyOf(mastery: number, options: MasteryOptions): Tendency { // 依阈值把分数转换成倾向标签。
  if (mastery < options.weakBelow) return "weak"; // 小于弱项阈值时返回weak。
  if (mastery < options.masteredFrom) return "learning"; // 未达掌握阈值时返回learning。
  return "mastered"; // 其余情况达到掌握。
}

/** 计算每个 topic 的 mastery。输入顺序不重要，会按作答时间排序。 */
export function computeMastery(
  answers: AnswerRecord[], // 输入答题记录数组。
  overrides: Partial<MasteryOptions> = {} // Partial允许只覆盖部分参数；默认空对象。
): TopicMastery[] { // 返回每个主题的掌握度对象数组。
  const options = { ...DEFAULT_MASTERY_OPTIONS, ...overrides }; // ...展开合并；后面的覆盖值替代默认值。

  // 按 topic 分组；没有 topic 的记录归入 Unassigned
  const groups = new Map<string, { isCorrect: boolean; answeredAt: string; order: number }[]>(); // Map按主题名映射到作答信息数组。

  answers.forEach((answer, order) => { // forEach逐条处理；order是当前位置索引。
    const topic = answer.topicName?.trim() || UNASSIGNED_TOPIC; // ?.安全访问并清理主题；空值时用兜底名。
    const list = groups.get(topic) ?? []; // 取已有列表；??缺失时新建空数组。
    list.push({ isCorrect: answer.isCorrect, answeredAt: answer.answeredAt, order }); // 保存正确与时间信息；order属性简写。
    groups.set(topic, list); // 将更新后的列表存回Map。
  });

  const results: TopicMastery[] = []; // 收集每个主题的计算结果。

  for (const [topic, list] of groups) { // 遍历Map条目；[]解构主题键和值列表。
    // 先按时间，时间相同（同一次作答）时保持输入顺序，保证结果稳定
    list.sort((a, b) => { // 原地排序；比较器决定先后。
      const diff = Date.parse(a.answeredAt) - Date.parse(b.answeredAt); // 日期转毫秒后相减。
      return diff !== 0 ? diff : a.order - b.order; // 时间不同时按时间；相同时按原输入顺序。
    });

    const answered = list.length; // 该主题答题总数。
    const correct = list.filter((a) => a.isCorrect).length; // 过滤正确记录并计数。
    const overallAccuracy = correct / answered; // 总体正确率。

    const recent = list.slice(-options.recentWindow); // 取末尾最近N题；负数表示从数组末端往前。
    const recentAnswered = recent.length; // 最近题数。
    const recentCorrect = recent.filter((a) => a.isCorrect).length; // 最近正确题数。
    const recentAccuracy = recentCorrect / recentAnswered; // 最近正确率。

    const mastery = round3( // 计算加权分数并四舍五入到三位。
      options.recentWeight * recentAccuracy + (1 - options.recentWeight) * overallAccuracy
    );

    const tendency = tendencyOf(mastery, options); // 依据阈值生成弱/学习中/掌握倾向。
    const enoughData = answered >= options.minAnswers; // >=判断是否达到正式判定所需最少题数。

    let explanation =
      `${correct} of ${answered} correct overall (${percent(overallAccuracy)}); ` +
      `last ${recentAnswered}: ${recentCorrect}/${recentAnswered} (${percent(recentAccuracy)}). ` +
      `Mastery = ${options.recentWeight} × recent + ${round3(1 - options.recentWeight)} × overall = ${mastery.toFixed(2)}.`;

    if (!enoughData) { // 数据不足时附加解释。
      explanation += ` Only ${answered} ${answered === 1 ? "answer" : "answers"} so far; at least ${options.minAnswers} are needed for a reliable result.`;
    }

    results.push({ // 将计算字段组成对象并追加结果列表。
      topic,
      answered,
      correct,
      overallAccuracy: round3(overallAccuracy),
      recentAnswered,
      recentCorrect,
      recentAccuracy: round3(recentAccuracy),
      mastery,
      status: enoughData ? tendency : "insufficient_data", // 条件表达式：够题数用倾向，否则标记数据不足。
      tendency,
      lastAnsweredAt: list[list.length - 1].answeredAt,
      explanation,
    });
  }

  return results.sort((a, b) => a.topic.localeCompare(b.topic)); // 按主题名称本地化排序后返回。
}

export type ReviewPlan = { // 复习计划类型，含三组主题数组。
  /** 数据足够、且需要复习的 topic：Weak 在前，其次 Learning；同级别内 mastery 低的在前 */
  review: TopicMastery[];
  /** 数据不足、但目前看起来偏弱的 topic：只是提示，需要多做几题才能确认 */
  tentative: TopicMastery[];
  mastered: TopicMastery[];
};

const byUrgency = (a: TopicMastery, b: TopicMastery) => // 比较两主题的紧急程度。
  a.mastery - b.mastery || Date.parse(a.lastAnsweredAt) - Date.parse(b.lastAnsweredAt); // 先分数低的优先；同分时较早作答者优先；||提供次级排序。

/** 把 topic 分成“需要复习 / 暂定需要练习 / 已掌握”。 */
export function buildReviewPlan(masteries: TopicMastery[]): ReviewPlan { // 输入掌握度数组，输出分组后的复习计划。
  const review = masteries
    .filter((m) => m.status === "weak" || m.status === "learning") // 保留弱项和学习中主题。
    .sort((a, b) => { // 自定义排序函数。
      const rank = (m: TopicMastery) => (m.status === "weak" ? 0 : 1); // weak排0，learning排1。
      return rank(a) - rank(b) || byUrgency(a, b); // 先按等级，再按紧急程度。
    });

  const tentative = masteries
    .filter((m) => m.status === "insufficient_data" && m.tendency !== "mastered") // 数据不足且尚未显示掌握倾向。
    .sort(byUrgency); // 按紧急程度排序。

  const mastered = masteries.filter((m) => m.status === "mastered").sort(byUrgency); // 筛出已掌握并排序。

  return { review, tentative, mastered }; // 返回对象属性简写。
}

export type AttemptSummary = { // 单次测验汇总结果类型。
  attemptId: string;
  completedAt: string; // 该次作答中最晚的作答时间
  correct: number;
  total: number;
  scorePercent: number; // 百分制，保留一位小数
};

/** 按“每次作答”汇总正确率，用于画趋势图。结果按时间从早到晚排列。 */
export function summarizeAttempts(
  answers: { attemptId: string; isCorrect: boolean; answeredAt: string }[] // 输入作答数组，每条含尝试ID、对错和时间。
): AttemptSummary[] { // 返回每次尝试的汇总数组。
  const groups = new Map<string, { correct: number; total: number; completedAt: string }>(); // Map按attemptId累计分数。

  for (const answer of answers) { // 逐条作答处理。
    const group = groups.get(answer.attemptId) ?? { correct: 0, total: 0, completedAt: answer.answeredAt }; // 取已有统计；首次遇到时初始化对象。

    group.total += 1; // 每题总数加一。
    if (answer.isCorrect) group.correct += 1; // 正确时正确数加一。
    if (Date.parse(answer.answeredAt) > Date.parse(group.completedAt)) { // 当前作答时间晚于已记录的完成时间。
      group.completedAt = answer.answeredAt; // 更新为较晚时间。
    }

    groups.set(answer.attemptId, group); // 保存更新后的累计对象。
  }

  return [...groups.entries()] // entries得到键值对；...展开为数组。
    .map(([attemptId, g]) => ({ // 解构每项的测验ID和统计对象，再映射为输出格式。
      attemptId,
      completedAt: g.completedAt,
      correct: g.correct,
      total: g.total,
      scorePercent: Math.round((g.correct / g.total) * 1000) / 10, // 换算百分数并四舍五入到一位小数。
    }))
    .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt)); // 按完成时间从早到晚排列。
} // 结束汇总函数。
