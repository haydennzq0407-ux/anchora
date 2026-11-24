export type Letter = "A" | "B" | "C" | "D"; // type定义编译期类型；|表示只能取四个选项字母。

export const LETTERS: Letter[] = ["A", "B", "C", "D"]; // 导出字母数组；:标类型；[]表示数组。

export type QuizQuestion = { // 测验题目字段结构。
  id: string;
  position: number;
  topic_name: string | null;
  question: string;
  options: Record<Letter, string>;
};

export type LoadedQuiz = { // 页面加载后的整份测验数据。
  id: string;
  title: string;
  document_id: string;
  requested_count?: number; // ?表示此字段可选。
  questions: QuizQuestion[];
};

export type ResultItem = { // 单题作答和判分结果。
  questionId: string;
  position: number;
  topic: string | null;
  selectedAnswer: Letter;
  correctAnswer: Letter;
  isCorrect: boolean;
  explanation: string;
  evidenceQuote: string;
  sourcePageNumber: number | null;
};

export type SubmitResult = { // 提交整份测验后返回的汇总数据。
  attemptId: string;
  correctAnswers: number;
  totalQuestions: number;
  scorePercent: number;
  results: ResultItem[];
};

export type ReportStatus = "sending" | "sent" | "error";
