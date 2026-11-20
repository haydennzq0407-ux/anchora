import type { CardData } from "@/lib/chat";

export type Source = { n: number; chunkId: string; page: number | null; text: string };
export type Stage = "thinking" | "searching" | "answering";

// What happens to a "make a quiz" proposal. The AI only proposes; nothing is created until the student confirms.
export type QuizState =
  | { status: "generating" }
  | { status: "ready"; quizId: string; returned: number; requested: number; summarisedAttemptId?: string }
  | { status: "failed"; error: string };

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: Source[];
  stage?: Stage; // set while this answer is still being produced
  basis?: "previous_answer"; // this answer only rewrites the previous one (no document search)
  error?: string;
  stopped?: boolean;
  card?: CardData; // a card the server attached to this answer
  quizState?: QuizState;
  // A progress card for a document that is being uploaded. It is not a chat message and is never sent to the AI.
  kind?: "upload";
  fileName?: string;
  uploadStatus?: "uploading" | "processing" | "done" | "failed";
  detail?: string;
  linkLabel?: string;
};
