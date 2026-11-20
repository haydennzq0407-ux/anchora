"use client";

const MAX_INPUT = 2000;

const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "inline-flex h-9 items-center justify-center rounded-lg border border-neutral-200 px-3 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50";

type ChatComposerProps = {
  input: string;
  onInputChange: (value: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onUploadClick: () => void;
  streaming: boolean;
  locked: boolean;
  uploading: boolean;
  generatingQuiz: boolean;
  canSend: boolean; // a document is selected
};

export default function ChatComposer({
  input,
  onInputChange,
  onSend,
  onStop,
  onUploadClick,
  streaming,
  locked,
  uploading,
  generatingQuiz,
  canSend,
}: ChatComposerProps) {
  return (
    <form
      className="mt-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSend(input);
      }}
    >
      <label htmlFor="chat-input" className="sr-only">
        Ask a question about the document
      </label>
      <div className="flex items-end gap-2">
        <button
          type="button"
          onClick={onUploadClick}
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
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={(event) => {
            // Enter sends, Shift+Enter adds a new line. Enter while choosing a character with an
            // input method (for example Chinese) must not send.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSend(input);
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
          className="min-h-[3.25rem] flex-1 resize-none rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-indigo-500 focus:outline-none"
        />

        {streaming ? (
          <button type="button" onClick={onStop} className={secondaryButton + " !h-10"}>
            Stop
          </button>
        ) : (
          <button type="submit" disabled={!input.trim() || !canSend || locked} className={primaryButton}>
            Send
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-neutral-500">
        Answers come from your document and can still be wrong. Check the sources. This chat is not
        saved: it is cleared when you refresh the page.
      </p>
    </form>
  );
}
