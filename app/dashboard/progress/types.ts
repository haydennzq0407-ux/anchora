export type Status = "weak" | "learning" | "mastered" | "insufficient_data";
export type Tendency = "weak" | "learning" | "mastered";

export type TopicRow = {
  topic: string;
  topicId: string | null;
  current: boolean;
  answered: number;
  correct: number;
  recentAnswered: number;
  recentCorrect: number;
  mastery: number;
  status: Status;
  tendency: Tendency;
  lastAnsweredAt: string;
  explanation: string;
};

export type NotPractisedTopic = { topic: string; topicId: string };

export type HistoryPoint = {
  attemptId: string;
  completedAt: string;
  correct: number;
  total: number;
  scorePercent: number;
};

export type MasteryData = {
  documentId: string;
  totals: {
    answered: number;
    correct: number;
    accuracy: number | null;
    truncated: boolean;
    excludedReported: number;
  };
  topics: TopicRow[];
  review: TopicRow[];
  tentative: TopicRow[];
  mastered: TopicRow[];
  notPractised: NotPractisedTopic[];
  history: HistoryPoint[];
  parameters: {
    recentWindow: number;
    recentWeight: number;
    minAnswers: number;
    weakBelow: number;
    masteredFrom: number;
  };
};
