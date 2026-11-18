export type QuizResultData = { // type声明只在编译期使用的数据形状；=指定类型；{}内逐项列属性。
  correctAnswers: number; // 正确题数；冒号后是数字类型；分号结束字段。
  totalQuestions: number; // 总题数。
  scorePercent: number; // 百分比数值。
  topics: { topic: string; correct: number; total: number }[]; // topics是数组；每项对象含主题文字、正确数、总数；[]表示数组。
}; // };结束类型定义。

/** 做完一份 quiz 回到聊天时显示的成绩摘要。数字来自数据库，不由模型生成。 */
export function buildQuizSummaryText(data: QuizResultData): string { // 声明函数；data参数按QuizResultData检查；返回string文本。
  const lines = [ // 创建待拼接的行数组；=把右侧数组赋给lines。
    `You scored ${data.correctAnswers} out of ${data.totalQuestions} (${Math.round(data.scorePercent)}%) on this quiz.`,
  ];

  if (data.topics.length > 0) { // if条件；点号取topics长度；>比较是否大于零。
    lines.push("By topic:"); // push把新行追加到数组末尾。
    data.topics.slice(0, 8).forEach((t) => lines.push(`- ${t.topic}: ${t.correct} of ${t.total} correct`)); // slice取前8项；forEach逐项执行；=>箭头函数；模板字符串${}插入属性。
  }

  lines.push("Ask me what to review next, or take another quiz."); // 追加固定提示语。

  return lines.join("\n"); // join用换行符连接所有行；\n表示换行字符。
} // 结束函数。
