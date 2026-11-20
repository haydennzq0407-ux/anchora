"use client";

import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import DocumentPicker from "../DocumentPicker";
import { useProcessedDocuments } from "../useProcessedDocuments";
import { ACCEPTED_FILES, UploadError, cleanupUnfinishedUploads, fileProblem, uploadAndProcess } from "@/lib/upload";
import { buildQuizSummaryText } from "@/lib/quiz-summary";
import type { QuizConfirmCard } from "@/lib/chat";
import ChatComposer from "./ChatComposer";
import MessageBubble from "./MessageBubble";
import { readChatStream } from "./chat-stream";
import type { ChatMessage } from "./types";

const MESSAGES_SENT = 10; // how many earlier messages are sent along with a new question
const MAX_MESSAGE_CHARS = 4000;

const STARTERS = [
  "Summarize the main ideas of this document.",
  "What are the key terms and what do they mean?",
  "What are the most important points to remember?",
];

const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50  ";

const secondaryButton =
  "inline-flex h-9 items-center justify-center rounded-lg border border-neutral-200 px-3 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50   ";

export default function ChatView() {
  const { documents, error: documentsError, selectedId, setSelectedId, addDocument } = useProcessedDocuments();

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
  const openedQuizzesRef = useRef(new Set<string>()); // messages whose quiz has already been opened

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

  // Remove leftovers of earlier uploads that never finished (closed tab, lost connection).
  // Runs in the background; it never touches documents that were processed successfully.
  useEffect(() => {
    void cleanupUnfinishedUploads();
  }, []);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Start the quiz automatically when the ready state is visible in Chat. If the user
  // navigated elsewhere while it generated, React Activity resumes this effect on return.
  useEffect(() => {
    if (typeof window === "undefined" || window.location.pathname !== "/dashboard/chat") return;

    const ready = messages.find((m) => m.quizState?.status === "ready" && !openedQuizzesRef.current.has(m.id));
    if (!ready || ready.quizState?.status !== "ready") return;

    openedQuizzesRef.current.add(ready.id);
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
      addDocument({ id: result.documentId, title: result.title });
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

      let finished = false;
      let received = false;

      await readChatStream(response.body, (event) => {
        if (isStale()) return false;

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
          const text = event.text;
          patch(answer.id, (m) => ({ content: m.content + text, stage: "answering" }));
        } else if (event.type === "done") {
          finished = true;
          patch(answer.id, { stage: undefined });
        } else if (event.type === "error") {
          finished = true;
          streamErrored = true;
          patch(answer.id, { stage: undefined, error: event.message || "Something went wrong." });
        }
      });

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
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">Chat</h1>
          <p className="mt-1.5 text-sm text-neutral-500">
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
        <p className="mt-3 text-sm text-neutral-600">{selectedTitle}</p>
      )}

      {documentsError && (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {documentsError}
        </p>
      )}

      {documents === null && !documentsError && (
        <div className="mt-8 animate-pulse space-y-3" aria-busy="true" aria-label="Loading">
          <div className="h-16 rounded-2xl bg-neutral-200" />
          <div className="h-24 rounded-2xl bg-neutral-200" />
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
            <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center">
              <p className="text-sm font-medium text-neutral-900">No processed documents yet</p>
              <p className="mt-1 text-sm text-neutral-500">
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
              className={`${messages.length > 0 ? "mt-4 " : ""}rounded-2xl border border-dashed border-neutral-300 px-6 py-10 text-center `}
            >
              <p className="text-sm font-medium text-neutral-900">Ask about your document</p>
              <p className="mt-1 text-sm text-neutral-500">
                Try one of these, or type your own question.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => handleSend(starter)}
                    disabled={streaming}
                    className="rounded-full border border-neutral-200 px-3 py-1.5 text-xs text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-50"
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
              className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-800"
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

          <ChatComposer
            input={input}
            onInputChange={setInput}
            onSend={handleSend}
            onStop={stop}
            onUploadClick={openFilePicker}
            streaming={streaming}
            locked={locked}
            uploading={uploading}
            generatingQuiz={generatingQuiz}
            canSend={Boolean(selectedId)}
          />
        </div>
      )}

      {dragActive && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-50/90 p-6 text-center">
          <p className="text-sm font-medium text-indigo-800">
            Drop one PDF or Word document to upload
          </p>
        </div>
      )}
    </div>
  );
}
