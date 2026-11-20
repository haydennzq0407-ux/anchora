import Link from "next/link";
import Spinner from "@/app/components/Spinner";
import type { LinkCard, QuizConfirmCard } from "@/lib/chat";
import type { ChatMessage, QuizState, Source } from "./types";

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
    <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-800">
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
              className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-indigo-50 px-1 align-baseline text-[10px] font-semibold text-indigo-700 transition hover:bg-indigo-100"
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
    <li key={s.n} id={sourceAnchor(message.id, s.n)} className="rounded-lg bg-neutral-50 px-3 py-2">
      <details>
        <summary className="cursor-pointer text-xs font-medium text-neutral-600">
          [{s.n}] {s.page !== null ? `Page ${s.page}` : "Document text"}
        </summary>
        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-neutral-600">
          {s.text}
        </p>
      </details>
    </li>
  );

  if (cited.length > 0) {
    return (
      <div className="mt-3">
        <p className="text-xs font-medium text-neutral-500">Sources</p>
        <ul className="mt-1.5 space-y-1.5">{cited.map(item)}</ul>
      </div>
    );
  }

  // The answer cites nothing (for example "not found in the document"): keep the searched passages out of the way
  if (finished && message.sources.length > 0 && !message.error) {
    return (
      <details className="mt-3">
        <summary className="cursor-pointer text-xs text-neutral-500">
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
      <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-neutral-200 bg-white px-4 py-3">
        <p className="text-xs font-medium text-neutral-500">{message.fileName}</p>

        {busy && (
          <p role="status" className="mt-1.5 flex items-center gap-2 text-sm text-neutral-600">
            <Spinner className="h-4 w-4" />
            {status === "uploading"
              ? "Uploading..."
              : "Processing: reading the text, creating topics and embeddings. This can take a minute or more, please keep this page open."}
          </p>
        )}

        {status === "done" && (
          <p className="mt-1.5 text-sm text-emerald-700">
            Ready. {message.detail}. Ask me anything about it.
          </p>
        )}

        {status === "failed" && (
          <p role="alert" className="mt-1.5 text-sm text-red-600">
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
      <Link href={card.href} className="font-medium text-indigo-600 underline underline-offset-4">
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
    <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-3">
      {state.status === "generating" && (
        <p role="status" className="flex items-center gap-2 text-sm text-neutral-700">
          <Spinner className="h-4 w-4" />
          Generating your {card.count}-question quiz {target}. This can take a minute or more, please keep this page open.
        </p>
      )}

      {state.status === "ready" && (
        <p role="status" className="text-sm text-neutral-700">Your quiz is ready. Opening it now…</p>
      )}

      {state.status === "failed" && (
        <p role="alert" className="text-sm text-red-600">{state.error} You can ask me to generate the quiz again.</p>
      )}
    </div>
  );
}

export default function MessageBubble({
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
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-indigo-600 px-4 py-2.5 text-sm leading-relaxed text-white">
          {message.content}
        </p>
      </li>
    );
  }

  const waiting = message.stage !== undefined && message.content === "";

  return (
    <li className="flex justify-start">
      <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-neutral-200 bg-white px-4 py-3">
        {waiting && (
          <p role="status" className="flex items-center gap-2 text-sm text-neutral-500">
            <Spinner className="h-4 w-4" />
            {message.stage === "thinking" ? "Thinking..." : message.stage === "searching" ? "Searching the document..." : "Writing the answer..."}
          </p>
        )}

        {message.content !== "" && <AnswerText message={message} />}

        {message.basis === "previous_answer" && message.content !== "" && (
          <p className="mt-2 text-xs italic text-neutral-500">
            Based on my previous answer. The document was not searched again.
          </p>
        )}

        {message.stopped && (
          <p className="mt-2 text-xs italic text-neutral-500">
            {message.content === "" ? "Stopped." : "Stopped before the answer was finished."}
          </p>
        )}

        {message.error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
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
