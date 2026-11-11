"use client";

import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/app/components/Spinner";
import DocumentPicker from "../DocumentPicker";
import { ACCEPTED_FILES, UploadError, fileProblem, uploadAndProcess } from "@/lib/upload";
import { buildQuizSummaryText } from "@/lib/quiz-summary";
import type { CardData, LinkCard, QuizConfirmCard } from "@/lib/chat";

type Source = { n: number; chunkId: string; page: number | null; text: string };
type Stage = "thinking" | "searching" | "answering";

// What happens to a "make a quiz" proposal. The AI only proposes; nothing is created until the student confirms.
type QuizState =
  | { status: "generating" }
  | { status: "ready"; quizId: string; returned: number; requested: number; summarisedAttemptId?: string; navigated?: boolean }
  | { status: "failed"; error: string };

type ChatMessage = {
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

type DocumentOption = { id: string; title: string };

const MAX_INPUT = 2000;
const MESSAGES_SENT = 10; // how many earlier messages are sent along with a new question
const MAX_MESSAGE_CHARS = 4000;

const STARTERS = [
  "Summarize the main ideas of this document.",
  "What are the key terms and what do they mean?",
  "What are the most important points to remember?",
];

const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400";

const secondaryButton =
  "inline-flex h-9 items-center justify-center rounded-lg border border-neutral-200 px-3 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800";

function sourceAnchor(messageId: string, n: number) {
  return `source-${messageId}-${n}`;
}

// Open a source and bring it into view when its [n] badge is clicked
function openSource(messageId: string, n: number) {
  const element = document.getElementById(sourceAnchor(messageId, n));
  const details = element?.querySelector("details");

  if (details) details.open = true;
  element?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
}

/** Shows the answer text, turning [1] [2] markers into small clickable badges */
function AnswerText({ message }: { message: ChatMessage }) {
  const parts = message.content.split(/(\[\d+\])/g);

  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
      {parts.map((part, i) => {
        const match = /^\[(\d+)\]$/.exec(part);
        const n = match ? Number(match[1]) : 0;

        // Only numbers that really exist become badges; anything else stays plain text
        if (match && message.sources.some((s) => s.n === n)) {
          return (
            <button
              key={i}
              type="button"
              onClick={() => openSource(message.id, n)}
              aria-label={`Show source ${n}`}
              className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-indigo-50 px-1 align-baseline text-[10px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
            >
              {n}
            </button>
          );
        }

        return <span key={i}>{part}</span>;
      })}
    </p>
  );
}

function SourceList({ message }: { message: ChatMessage }) {
  const finished = message.stage === undefined;
  const cited = message.sources.filter((s) => message.content.includes(`[${s.n}]`));

  const item = (s: Source) => (
    <li key={s.n} id={sourceAnchor(message.id, s.n)} className="rounded-lg bg-neutral-50 px-3 py-2 dark:bg-neutral-800/50">
      <details>
        <summary className="cursor-pointer text-xs font-medium text-neutral-600 dark:text-neutral-300">
          [{s.n}] {s.page !== null ? `Page ${s.page}` : "Document text"}
        </summary>
        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
          {s.text}
        </p>
      </details>
    </li>
  );

  if (cited.length > 0) {
    return (
      <div className="mt-3">
        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Sources</p>
        <ul className="mt-1.5 space-y-1.5">{cited.map(item)}</ul>
      </div>
    );
  }

  // The answer cites nothing (for example "not found in the document"): keep the searched passages out of the way
  if (finished && message.sources.length > 0 && !message.error) {
    return (
      <details className="mt-3">
        <summary className="cursor-pointer text-xs text-neutral-500 dark:text-neutral-400">
          Passages searched ({message.sources.length})
        </summary>
        <ul className="mt-1.5 space-y-1.5">{message.sources.map(item)}</ul>
      </details>
    );
  }

  return null;
}

function UploadCard({ message }: { message: ChatMessage }) {
  const status = message.uploadStatus;
  const busy = status === "uploading" || status === "processing";

  return (
    <li className="flex justify-start">
      <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900/50">
        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{message.fileName}</p>

        {busy && (
          <p role="status" className="mt-1.5 flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300">
            <Spinner className="h-4 w-4" />
            {status === "uploading"
              ? "Uploading..."
              : "Processing: reading the text, creating topics and embeddings. This can take a minute or more, please keep this page open."}
          </p>
        )}

        {status === "done" && (
          <p className="mt-1.5 text-sm text-emerald-700 dark:text-emerald-300">
            Ready. {message.detail}. Ask me anything about it.
          </p>
        )}

        {status === "failed" && (
          <p role="alert" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
            {message.detail}{" "}
            {message.linkLabel && (
              <Link href="/dashboard/documents" className="font-medium underline underline-offset-4">
                {message.linkLabel}
              </Link>
            )}
          </p>
        )}
      </div>
    </li>
  );
}

function LinkCardView({ card }: { card: LinkCard }) {
  return (
    <p className="mt-3 text-sm">
      <Link href={card.href} className="font-medium text-indigo-600 underline underline-offset-4 dark:text-indigo-400">
        {card.label} &rarr;
      </Link>
    </p>
  );
}

function QuizCardView({
  message,
}: {
  message: ChatMessage;
}) {
  const card = message.card as QuizConfirmCard;
  const state: QuizState = message.quizState ?? { status: "generating" };
  const target = card.topicName ? `on \u201c${card.topicName}\u201d` : "on the whole document";

  return (
    <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-3 dark:border-indigo-900/50 dark:bg-indigo-950/30">
      {state.status === "generating" && (
        <p role="status" className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
          <Spinner className="h-4 w-4" />
          Generating your {card.count}-question quiz {target}. This can take a minute or more, please keep this page open.
        </p>
      )}

      {state.status === "ready" && (
        <p role="status" className="text-sm text-neutral-700 dark:text-neutral-300">Your quiz is ready. Opening it now…</p>
      )}

      {state.status === "failed" && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">{state.error} You can ask me to generate the quiz again.</p>
      )}
    </div>
  );
}

function MessageBubble({
  message,
}: {
  message: ChatMessage;
}) {
  if (message.kind === "upload") {
    return <UploadCard message={message} />;
  }

  if (message.role === "user") {
    return (
      <li className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-indigo-600 px-4 py-2.5 text-sm leading-relaxed text-white dark:bg-indigo-500">
          {message.content}
        </p>
      </li>
    );
  }

  const waiting = message.stage !== undefined && message.content === "";

  return (
    <li className="flex justify-start">
      <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900/50">
        {waiting && (
          <p role="status" className="flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
            <Spinner className="h-4 w-4" />
            {message.stage === "thinking" ? "Thinking..." : message.stage === "searching" ? "Searching the document..." : "Writing the answer..."}
          </p>
        )}

        {message.content !== "" && <AnswerText message={message} />}

        {message.basis === "previous_answer" && message.content !== "" && (
          <p className="mt-2 text-xs italic text-neutral-500 dark:text-neutral-400">
            Based on my previous answer. The document was not searched again.
          </p>
        )}

        {message.stopped && (
          <p className="mt-2 text-xs italic text-neutral-500 dark:text-neutral-400">
            {message.content === "" ? "Stopped." : "Stopped before the answer was finished."}
          </p>
        )}

        {message.error && (
          <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
            {message.error}
          </p>
        )}

        <SourceList message={message} />

        {message.card?.kind === "link" && <LinkCardView card={message.card} />}

        {message.card?.kind === "confirm_quiz" && <QuizCardView message={message} />}
      </div>
    </li>
  );
}

export default function ChatView() {
  const [documents, setDocuments] = useState<DocumentOption[] | null>(null);
  const [documentsError, setDocumentsError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [uploading, setUploading] = useState(false); // a document is being uploaded and processed
  const [dragActive, setDragActive] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null); // waiting for the user to confirm
  const [generatingQuiz, setGeneratingQuiz] = useState(false); // a quiz is being created
  const locked = uploading || generatingQuiz; // things that must not be interrupted

  const supabase = createClient();
  const router = useRouter();

  const idRef = useRef(0);
  const runRef = useRef(0); // identifies the current question; bumped to ignore a stream we no longer want
  const abortRef = useRef<AbortController | null>(null);
  const uploadRunRef = useRef(0); // identifies the current upload; bumped to stop updating the screen for it
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]); // the latest messages, for code that runs outside a render
  const endRef = useRef<HTMLDivElement | null>(null);

  const newId = () => `m${++idRef.current}`;

  // Upload cards are shown in the conversation but are not part of it: they are never sent to the AI
  const chatMessages = messages.filter((m) => m.kind !== "upload");

  const patch = (id: string, change: Partial<ChatMessage> | ((m: ChatMessage) => Partial<ChatMessage>)) =>
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...(typeof change === "function" ? change(m) : change) } : m))
    );

  // With cacheComponents, Next.js keeps this page mounted but hidden (React Activity) while the user
  // is on another route. The chat itself is kept (it lives in this page's state), but a running answer
  // is cancelled so it does not keep using the AI service in the background.
  useLayoutEffect(() => {
    return () => {
      runRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      setStreaming(false);

      // An upload or a quiz that is being created keeps running on the server, and this page keeps tracking it
      // in the background. When the student comes back the result is already there. Only a question waiting
      // for confirmation is dropped.
      setPendingFile(null);

      setMessages((prev) => prev.map((m) => (m.stage ? { ...m, stage: undefined, stopped: true } : m)));
    };
  }, []);

  // Load the user's processed documents
  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (cancelled) return;

        if (userError || !user) {
          setDocumentsError("You must be logged in.");
          return;
        }

        const { data: rows, error } = await supabase
          .from("documents")
          .select("id, title")
          .eq("user_id", user.id)
          .eq("processing_status", "processed")
          .order("created_at", { ascending: false });

        if (cancelled) return;

        if (error) {
          console.error(error);
          setDocumentsError("Failed to load your documents.");
          return;
        }

        const list: DocumentOption[] = rows ?? [];

        setDocumentsError("");
        setDocuments(list);
        setSelectedId((current) =>
          current && list.some((d) => d.id === current) ? current : (list[0]?.id ?? null)
        );
      } catch (error) {
        console.error(error);
        if (!cancelled) setDocumentsError("Failed to load your documents.");
      }
    }

    loadDocuments();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Start the quiz automatically when the ready state is visible in Chat. If the user
  // navigated elsewhere while it generated, React Activity resumes this effect on return.
  useEffect(() => {
    if (typeof window === "undefined" || window.location.pathname !== "/dashboard/chat") return;

    const ready = messages.find((m) => m.quizState?.status === "ready" && !m.quizState.navigated);
    if (!ready || ready.quizState?.status !== "ready") return;

    patch(ready.id, { quizState: { ...ready.quizState, navigated: true } });
    router.push(`/dashboard/quiz/${ready.quizState.quizId}?from=chat`);
  }, [messages, router]);

  // When the page is shown again (for example after finishing a quiz), look for results of quizzes that were
  // started from this chat and add a short summary to the conversation. This effect runs again every time
  // the page becomes visible.
  useEffect(() => {
    let cancelled = false;

    async function checkQuizResults() {
      for (const message of messagesRef.current) {
        const state = message.quizState;

        if (state?.status !== "ready") continue;

        try {
          const response = await fetch(`/api/quiz/${state.quizId}/result`);
          const data = await response.json().catch(() => null);

          if (cancelled || !response.ok || !data?.attempted) continue;

          // Re-read the current state: it may have changed while we were waiting
          const current = messagesRef.current.find((m) => m.id === message.id)?.quizState;

          if (current?.status !== "ready" || current.summarisedAttemptId === data.attemptId) continue;

          patch(message.id, { quizState: { ...current, summarisedAttemptId: data.attemptId } });
          setMessages((prev) => [
            ...prev,
            { id: newId(), role: "assistant", content: buildQuizSummaryText(data), sources: [] },
          ]);
        } catch (error) {
          console.error(error);
        }
      }
    }

    checkQuizResults();

    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the newest message in view
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages]);

  function resetChat() {
    runRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setMessages([]);
    setInput("");
    setPendingFile(null);
  }

  function changeDocument(id: string) {
    resetChat(); // a chat is always about one document
    setSelectedId(id);
  }

  function stop() {
    abortRef.current?.abort();
  }

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  function handlePickedFile(file: File) {
    if (streaming || locked) return;

    const problem = fileProblem(file);

    if (problem) {
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: "assistant", kind: "upload", content: "", sources: [], fileName: file.name, uploadStatus: "failed", detail: problem },
      ]);
      return;
    }

    // A chat is about one document, so a new document means a new chat. Ask before clearing a real conversation.
    if (chatMessages.length > 0) {
      setPendingFile(file);
      return;
    }

    startUpload(file);
  }

  function handleFileDrag(event: DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes("Files")) return false;
    event.preventDefault();
    return true;
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (!handleFileDrag(event)) return;
    setDragActive(false);

    if (streaming || locked) return;

    const files = Array.from(event.dataTransfer.files);
    if (files.length > 1) {
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: "assistant",
          kind: "upload",
          content: "",
          sources: [],
          fileName: "Multiple files",
          uploadStatus: "failed",
          detail: "Please drop one PDF or Word document at a time.",
        },
      ]);
      return;
    }

    if (files[0]) handlePickedFile(files[0]);
  }

  async function startUpload(file: File) {
    resetChat();

    const run = ++uploadRunRef.current;
    const isStale = () => run !== uploadRunRef.current;

    const card: ChatMessage = {
      id: newId(),
      role: "assistant",
      kind: "upload",
      content: "",
      sources: [],
      fileName: file.name,
      uploadStatus: "uploading",
    };

    setMessages([card]);
    setUploading(true);

    try {
      const result = await uploadAndProcess(supabase, file, (stage) => {
        if (!isStale()) patch(card.id, { uploadStatus: stage });
      });

      if (isStale()) return;

      patch(card.id, {
        uploadStatus: "done",
        fileName: result.title,
        detail: `${result.chunkCount} passages, ${result.topicCount} topics`,
      });

      // The new document becomes the one this chat is about
      setDocuments((prev) => [{ id: result.documentId, title: result.title }, ...(prev ?? []).filter((d) => d.id !== result.documentId)]);
      setSelectedId(result.documentId);
    } catch (error) {
      if (isStale()) return;

      const known = error instanceof UploadError;
      if (!known) console.error(error);

      patch(card.id, {
        uploadStatus: "failed",
        detail: known ? error.message : "Something went wrong while uploading. Please try again.",
        linkLabel: known ? error.linkLabel : undefined,
      });
    } finally {
      if (!isStale()) setUploading(false);
    }
  }

  async function handleGenerate(messageId: string, card: QuizConfirmCard) {
    if (!selectedId || locked) return;

    patch(messageId, { quizState: { status: "generating" } });
    setGeneratingQuiz(true);

    try {
      // The same endpoint the Documents page uses. The student has just confirmed, so this is deliberate.
      const response = await fetch("/api/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: selectedId, count: card.count, ...(card.topicId ? { topicId: card.topicId } : {}) }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.quiz?.id) {
        patch(messageId, { quizState: { status: "failed", error: data?.error || "Failed to generate the quiz." } });
        return;
      }

      patch(messageId, {
        quizState: { status: "ready", quizId: data.quiz.id, returned: data.quiz.returned, requested: data.quiz.requested },
      });
    } catch (error) {
      console.error(error);
      patch(messageId, { quizState: { status: "failed", error: "Could not reach the server. Please try again." } });
    } finally {
      setGeneratingQuiz(false);
    }
  }

  async function handleSend(raw: string) {
    const text = raw.trim();

    if (!text || streaming || locked || !selectedId) return;

    const run = ++runRef.current;
    const isStale = () => run !== runRef.current;

    // Earlier messages for context. Answers that failed (and the question they belong to) are left out.
    const history = chatMessages
      .filter((m, i) => {
        if (m.role === "assistant") return !m.error && m.content.trim() !== "";
        return !chatMessages[i + 1]?.error && chatMessages[i + 1]?.content.trim() !== "";
      })
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_CHARS) }))
      .slice(-(MESSAGES_SENT - 1));

    const answer: ChatMessage = { id: newId(), role: "assistant", content: "", sources: [], stage: "thinking" };
    let requestedQuiz: QuizConfirmCard | null = null;
    let streamErrored = false;

    setMessages((prev) => [...prev, { id: newId(), role: "user", content: text, sources: [] }, answer]);
    setInput("");
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: selectedId,
          messages: [...history, { role: "user", content: text.slice(0, MAX_MESSAGE_CHARS) }],
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => null);
        if (!isStale()) {
          patch(answer.id, { stage: undefined, error: data?.error || "Something went wrong. Please try again." });
        }
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      let received = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;

          let event: { type: string; stage?: Stage; basis?: "previous_answer"; card?: CardData; sources?: Source[]; text?: string; message?: string };

          try {
            event = JSON.parse(line);
          } catch {
            continue;
          }

          if (isStale()) return;

          if (event.type === "status" && event.stage) {
            patch(answer.id, { stage: event.stage, ...(event.basis ? { basis: event.basis } : {}) });
          } else if (event.type === "card" && event.card) {
            const card = event.card;
            if (card.kind === "confirm_quiz") {
              requestedQuiz = card;
              patch(answer.id, { card, quizState: { status: "generating" } });
            } else {
              patch(answer.id, { card });
            }
          } else if (event.type === "sources" && event.sources) {
            patch(answer.id, { sources: event.sources });
          } else if (event.type === "delta" && event.text) {
            received = true;
            patch(answer.id, (m) => ({ content: m.content + event.text, stage: "answering" }));
          } else if (event.type === "done") {
            finished = true;
            patch(answer.id, { stage: undefined });
          } else if (event.type === "error") {
            finished = true;
            streamErrored = true;
            patch(answer.id, { stage: undefined, error: event.message || "Something went wrong." });
          }
        }
      }

      if (!finished && !isStale()) {
        patch(answer.id, {
          stage: undefined,
          error: received ? "The answer was interrupted." : "The connection closed before an answer arrived.",
        });
      }

      if (finished && requestedQuiz && !streamErrored && !isStale()) {
        await handleGenerate(answer.id, requestedQuiz);
      }
    } catch (error) {
      if (isStale()) return;

      if (controller.signal.aborted) {
        patch(answer.id, { stage: undefined, stopped: true });
      } else {
        console.error(error);
        patch(answer.id, { stage: undefined, error: "Could not reach the server. Please try again." });
      }
    } finally {
      if (!isStale()) {
        setStreaming(false);
        abortRef.current = null;
      }
    }
  }

  const selectedTitle = documents?.find((d) => d.id === selectedId)?.title;
  const hasDocuments = documents !== null && documents.length > 0;

  return (
    <div
      className="relative max-w-3xl"
      onDragEnter={(event) => {
        if (handleFileDrag(event) && !streaming && !locked) setDragActive(true);
      }}
      onDragOver={handleFileDrag}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragActive(false);
      }}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILES}
        aria-label="Choose a document to upload"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // so the same file can be chosen again
          if (file) handlePickedFile(file);
        }}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">Chat</h1>
          <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
            Ask questions about one of your documents. Answers show where they come from.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {documents && documents.length > 1 && (
            <DocumentPicker
              ariaLabel="Choose a document for chat"
              options={documents}
              value={selectedId ?? ""}
              onChange={changeDocument}
              disabled={locked}
            />
          )}

          <button type="button" onClick={resetChat} disabled={messages.length === 0 || locked} className={secondaryButton}>
            New chat
          </button>
        </div>
      </div>

      {documents && documents.length === 1 && selectedTitle && (
        <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">{selectedTitle}</p>
      )}

      {documentsError && (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {documentsError}
        </p>
      )}

      {documents === null && !documentsError && (
        <div className="mt-8 animate-pulse space-y-3" aria-busy="true" aria-label="Loading">
          <div className="h-16 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-24 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
        </div>
      )}

      {documents && documents.length === 0 && (
        <>
          {messages.length > 0 && (
            <ol role="log" aria-live="polite" aria-label="Conversation" className="mt-8 space-y-4">
              {messages.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
            </ol>
          )}

          {!uploading && (
            <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center dark:border-neutral-700">
              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-50">No processed documents yet</p>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Upload a PDF or Word document and ask questions about it here.
              </p>
              <button type="button" onClick={openFilePicker} className={`${primaryButton} mt-5`}>
                Choose a file
              </button>
            </div>
          )}
        </>
      )}

      {hasDocuments && (
        <div className="mt-8">
          {messages.length > 0 && (
            <ol role="log" aria-live="polite" aria-label="Conversation" className="space-y-4">
              {messages.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
            </ol>
          )}

          {chatMessages.length === 0 && !locked && (
            <div
              className={`${messages.length > 0 ? "mt-4 " : ""}rounded-2xl border border-dashed border-neutral-300 px-6 py-10 text-center dark:border-neutral-700`}
            >
              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-50">Ask about your document</p>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Try one of these, or type your own question.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => handleSend(starter)}
                    disabled={streaming}
                    className="rounded-full border border-neutral-200 px-3 py-1.5 text-xs text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={endRef} />

          {pendingFile && (
            <div
              role="group"
              aria-label="Confirm upload"
              className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
            >
              <p>
                Uploading &ldquo;{pendingFile.name}&rdquo; starts a new chat about that document. Your current chat
                will be cleared.
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => startUpload(pendingFile)} className={`${primaryButton} !h-8`}>
                  Upload and start a new chat
                </button>
                <button type="button" onClick={() => setPendingFile(null)} className={`${secondaryButton} !h-8`}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              handleSend(input);
            }}
          >
            <label htmlFor="chat-input" className="sr-only">
              Ask a question about the document
            </label>
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={openFilePicker}
                disabled={streaming || locked}
                aria-label="Upload a document"
                title="Upload a document"
                className={`${secondaryButton} !h-10 !px-2.5`}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                </svg>
              </button>
              <textarea
                id="chat-input"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  // Enter sends, Shift+Enter adds a new line. Enter while choosing a character with an
                  // input method (for example Chinese) must not send.
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    handleSend(input);
                  }
                }}
                rows={2}
                maxLength={MAX_INPUT}
                disabled={locked}
                placeholder={
                  uploading
                    ? "Wait until the document is ready..."
                    : generatingQuiz
                      ? "Wait until the quiz is ready..."
                      : "Ask a question about this document..."
                }
                className="min-h-[3.25rem] flex-1 resize-none rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-indigo-500 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
              />

              {streaming ? (
                <button type="button" onClick={stop} className={secondaryButton + " !h-10"}>
                  Stop
                </button>
              ) : (
                <button type="submit" disabled={!input.trim() || !selectedId || locked} className={primaryButton}>
                  Send
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
              Answers come from your document and can still be wrong. Check the sources. This chat is not
              saved: it is cleared when you refresh the page.
            </p>
          </form>
        </div>
      )}

      {dragActive && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-50/90 p-6 text-center dark:bg-indigo-950/90">
          <p className="text-sm font-medium text-indigo-800 dark:text-indigo-200">
            Drop one PDF or Word document to upload
          </p>
        </div>
      )}
    </div>
  );
}
