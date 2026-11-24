export type Status = "weak" | "learning" | "mastered" | "insufficient_data"; // 正式掌握状态联合类型；|表示可选字符串。
export type Tendency = "weak" | "learning" | "mastered"; // 掌握倾向的联合类型。

export type TopicRow = { // 单个主题掌握度行的数据结构。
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

export type NotPractisedTopic = { topic: string; topicId: string }; // 未练习主题的名称和ID。

export type HistoryPoint = { // 趋势图中的单次测验数据点。
  attemptId: string;
  completedAt: string;
  correct: number;
  total: number;
  scorePercent: number;
};

export type MasteryData = { // 掌握度页面整体数据结构。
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
