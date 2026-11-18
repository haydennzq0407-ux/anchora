// Zod 在服务器运行时检查客户端提交的数据形状。
import { z } from "zod"; // 导入Zod，在服务器端验证提交数据。

export type Letter = "A" | "B" | "C" | "D"; // 联合类型只允许四个选项字母。

// 答题提交请求的验证规则，错误数据在进入判分逻辑前就会被拒绝。
export const SubmitSchema = z.object({ // 定义提交请求对象的校验schema。
  quizId: z.uuid(), // quizId必须符合UUID格式。
  // 前端在开始作答时记录的时间（可选），用来统计完成一份 quiz 花了多久
  startedAt: z.iso.datetime().optional(), // 可选的ISO日期时间字符串。
  answers: z
    .array(
      z.object({
        questionId: z.uuid(), // 每个回答引用一个UUID题目ID。
        answer: z.enum(["A", "B", "C", "D"]), // 选择必须是四个字母之一。
      })
    )
    .min(1) // answers数组至少包含一道题。
    .max(50), // 最多允许提交50个答案。
}); // 结束对象schema。

export type SubmittedAnswer = z.infer<typeof SubmitSchema>["answers"][number]; // 推导校验类型，再取answers数组中单个元素类型。

export type GradableQuestion = { // 数据库题目中判分需要的字段类型。
  id: string;
  position: number;
  topic_id: string | null;
  topic_name: string | null;
  correct_answer: Letter;
  explanation: string;
  evidence_quote: string;
  source_page_number: number | null;
};

export type GradedAnswer = GradableQuestion & { // &合并题目字段和用户选择/判分结果字段。
  selected_answer: Letter;
  is_correct: boolean;
};

// 提交的内容本身有问题（缺题、重复、题目不属于这份 quiz），消息可以直接显示给用户
export class GradingError extends Error {} // 自定义判分错误类型，继承原生Error。

/**
 * 判分。判分只在服务端用数据库里的答案进行，绝不相信前端传来的"是否正确"。
 * 必须一次回答 quiz 里的所有题，且每题只能答一次。
 */
// 只根据数据库中的题目答案判分，返回逐题结果和汇总分数。
export function gradeAnswers(
  questions: GradableQuestion[], // 此测验的数据库题目列表。
  answers: SubmittedAnswer[] // 前端提交的答案列表。
): { results: GradedAnswer[]; score: number; total: number } { // 返回逐题结果、得分和题目总数。
  // 题目 ID -> 题目，便于确认提交答案是否属于此 quiz。
  const byId = new Map(questions.map((q) => [q.id, q])); // map生成[id,题目]条目；Map便于按ID查题。
  // 题目 ID -> 用户选择；Map 可用于检测重复作答。
  const selectedById = new Map<string, Letter>(); // 用户题目ID到选项字母的映射。

  for (const answer of answers) { // 逐项验证用户提交。
    if (!byId.has(answer.questionId)) { // has判断题目ID是否属于当前测验。
      throw new GradingError("One of the answers does not belong to this quiz.");
    }

    if (selectedById.has(answer.questionId)) { // 已出现过同一ID则属于重复提交。
      throw new GradingError("Each question can only be answered once.");
    }

    selectedById.set(answer.questionId, answer.answer); // 保存该题所选字母。
  }

  if (selectedById.size !== questions.length) { // Map答案数必须等于题目数，否则有题未答。
    throw new GradingError("Please answer every question before submitting.");
  }

  // 复制后排序，避免修改调用方传入的题目数组。
  const results = [...questions] // ...复制数组，避免改变调用方传入的原数组。
    .sort((a, b) => a.position - b.position) // 按题目位置升序。
    .map((question) => { // 逐题生成判分结果。
      const selected = selectedById.get(question.id) as Letter; // 按ID读取答案；as断言完整性检查后一定存在。

      return {
        ...question, // 展开保留题目全部字段。
        selected_answer: selected, // 加入用户选项。
        is_correct: selected === question.correct_answer, // ===严格比较用户答案与正确答案。
      };
    });

  return {
    results,
    score: results.filter((r) => r.is_correct).length, // 筛出正确题并计数。
    total: results.length, // 总题数等于结果数组长度。
  };
}

const MAX_ATTEMPT_AGE_MS = 24 * 60 * 60 * 1000; // 24小时换算成毫秒：24×60×60×1000。

/**
 * 决定记录哪个"开始时间"：前端传来的时间只有在"不在未来、且不超过 24 小时前"时才采用，
 * 否则（没传、时钟不准、乱填）一律用服务器当前时间。
 */
// 防止客户端伪造过远的开始时间；异常时间统一回退到服务器当前时间。
export function resolveStartedAt(raw: string | undefined, now: Date): Date { // 解析并限制客户端提供的开始时间。
  if (!raw) return now; // 没有时间字符串时使用服务器当前时间。

  const candidate = new Date(raw); // 将输入字符串解析成Date对象。
  const age = now.getTime() - candidate.getTime(); // 两个时间的毫秒数相减得到相隔时间。

  if (Number.isNaN(age) || age < 0 || age > MAX_ATTEMPT_AGE_MS) { // 无效、未来或超过24小时的时间都不采纳。
    return now; // 回退服务器时间。
  }

  return candidate; // 时间有效时返回客户端开始时间。
}

// 百分制，保留一位小数
// 将正确题数转换为百分比，并保留一位小数。
export function scorePercent(correct: number, total: number): number { // 计算百分制得分并保留一位小数。
  return total === 0 ? 0 : Math.round((correct / total) * 1000) / 10; // 总题数为零时给0；否则正确率换算成百分数。
} // 结束函数。
