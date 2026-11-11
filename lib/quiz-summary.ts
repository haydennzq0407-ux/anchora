export type QuizResultData = {
  correctAnswers: number;
  totalQuestions: number;
  scorePercent: number;
  topics: { topic: string; correct: number; total: number }[];
};

/** 做完一份 quiz 回到聊天时显示的成绩摘要。数字来自数据库，不由模型生成。 */
export function buildQuizSummaryText(data: QuizResultData): string {
  const lines = [
    `You scored ${data.correctAnswers} out of ${data.totalQuestions} (${Math.round(data.scorePercent)}%) on this quiz.`,
  ];

  if (data.topics.length > 0) {
    lines.push("By topic:");
    data.topics.slice(0, 8).forEach((t) => lines.push(`- ${t.topic}: ${t.correct} of ${t.total} correct`));
  }

  lines.push("Ask me what to review next, or take another quiz.");

  return lines.join("\n");
}
