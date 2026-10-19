// Zod 在服务器运行时检查客户端提交的数据形状。
import { z } from "zod";

export type Letter = "A" | "B" | "C" | "D";

// 答题提交请求的验证规则，错误数据在进入判分逻辑前就会被拒绝。
export const SubmitSchema = z.object({
  quizId: z.uuid(),
  // 前端在开始作答时记录的时间（可选），用来统计完成一份 quiz 花了多久
  startedAt: z.iso.datetime().optional(),
  answers: z
    .array(
      z.object({
        questionId: z.uuid(),
        answer: z.enum(["A", "B", "C", "D"]),
      })
    )
    .min(1)
    .max(50),
});

export type SubmittedAnswer = z.infer<typeof SubmitSchema>["answers"][number];

export type GradableQuestion = {
  id: string;
  position: number;
  topic_id: string | null;
  topic_name: string | null;
  correct_answer: Letter;
  explanation: string;
  evidence_quote: string;
  source_page_number: number | null;
};

export type GradedAnswer = GradableQuestion & {
  selected_answer: Letter;
  is_correct: boolean;
};

// 提交的内容本身有问题（缺题、重复、题目不属于这份 quiz），消息可以直接显示给用户
export class GradingError extends Error {}

/**
 * 判分。判分只在服务端用数据库里的答案进行，绝不相信前端传来的"是否正确"。
 * 必须一次回答 quiz 里的所有题，且每题只能答一次。
 */
// 只根据数据库中的题目答案判分，返回逐题结果和汇总分数。
export function gradeAnswers(
  questions: GradableQuestion[],
  answers: SubmittedAnswer[]
): { results: GradedAnswer[]; score: number; total: number } {
  // 题目 ID -> 题目，便于确认提交答案是否属于此 quiz。
  const byId = new Map(questions.map((q) => [q.id, q]));
  // 题目 ID -> 用户选择；Map 可用于检测重复作答。
  const selectedById = new Map<string, Letter>();

  for (const answer of answers) {
    if (!byId.has(answer.questionId)) {
      throw new GradingError("One of the answers does not belong to this quiz.");
    }

    if (selectedById.has(answer.questionId)) {
      throw new GradingError("Each question can only be answered once.");
    }

    selectedById.set(answer.questionId, answer.answer);
  }

  if (selectedById.size !== questions.length) {
    throw new GradingError("Please answer every question before submitting.");
  }

  // 复制后排序，避免修改调用方传入的题目数组。
  const results = [...questions]
    .sort((a, b) => a.position - b.position)
    .map((question) => {
      const selected = selectedById.get(question.id) as Letter;

      return {
        ...question,
        selected_answer: selected,
        is_correct: selected === question.correct_answer,
      };
    });

  return {
    results,
    score: results.filter((r) => r.is_correct).length,
    total: results.length,
  };
}

const MAX_ATTEMPT_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * 决定记录哪个"开始时间"：前端传来的时间只有在"不在未来、且不超过 24 小时前"时才采用，
 * 否则（没传、时钟不准、乱填）一律用服务器当前时间。
 */
// 防止客户端伪造过远的开始时间；异常时间统一回退到服务器当前时间。
export function resolveStartedAt(raw: string | undefined, now: Date): Date {
  if (!raw) return now;

  const candidate = new Date(raw);
  const age = now.getTime() - candidate.getTime();

  if (Number.isNaN(age) || age < 0 || age > MAX_ATTEMPT_AGE_MS) {
    return now;
  }

  return candidate;
}

// 百分制，保留一位小数
// 将正确题数转换为百分比，并保留一位小数。
export function scorePercent(correct: number, total: number): number {
  return total === 0 ? 0 : Math.round((correct / total) * 1000) / 10;
}
