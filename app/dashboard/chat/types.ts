import type { CardData } from "@/lib/chat"; // 仅导入聊天卡片类型；@/为项目根路径别名。

export type Source = { n: number; chunkId: string; page: number | null; text: string }; // 来源卡片数据类型。
export type Stage = "thinking" | "searching" | "answering"; // 助手处理阶段的可选值。

// What happens to a "make a quiz" proposal. The AI only proposes; nothing is created until the student confirms.
export type QuizState = // 判别联合：测验生成中、就绪或失败。
  | { status: "generating" }
  | { status: "ready"; quizId: string; returned: number; requested: number; summarisedAttemptId?: string }
  | { status: "failed"; error: string };

export type ChatMessage = { // 聊天界面的一条消息及其UI状态。
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: Source[];
  stage?: Stage; // ?为可选；生成期间保存阶段。
  basis?: "previous_answer"; // 可选标记：本条基于旧答案改写。
  error?: string;
  stopped?: boolean;
  card?: CardData; // 服务器附加的可选卡片。
  quizState?: QuizState;
  // A progress card for a document that is being uploaded. It is not a chat message and is never sent to the AI.
  kind?: "upload"; // UI项为上传进度卡片时使用此标记。
  fileName?: string; // 可选上传文件名。
  uploadStatus?: "uploading" | "processing" | "done" | "failed"; // 上传状态联合类型。
  detail?: string;
  linkLabel?: string;
};
