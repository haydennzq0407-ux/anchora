export type Letter = "A" | "B" | "C" | "D";

export const LETTERS: Letter[] = ["A", "B", "C", "D"];

export type QuizQuestion = {
  id: string;
  position: number;
  topic_name: string | null;
  question: string;
  options: Record<Letter, string>;
};

export type LoadedQuiz = {
  id: string;
  title: string;
  document_id: string;
  requested_count?: number;
  questions: QuizQuestion[];
};

export type ResultItem = {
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

export type SubmitResult = {
  attemptId: string;
  correctAnswers: number;
  totalQuestions: number;
  scorePercent: number;
  results: ResultItem[];
};

export type ReportStatus = "sending" | "sent" | "error";
