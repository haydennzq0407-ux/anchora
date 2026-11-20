import { LETTERS, type Letter, type QuizQuestion, type ReportStatus, type ResultItem } from "./types";

const REPORT_OPTIONS = [
  { value: "wrong_answer", label: "The answer is wrong" },
  { value: "unclear", label: "The question is unclear" },
  { value: "off_topic", label: "Not from my material" },
  { value: "other", label: "Other problem" },
] as const;

type QuestionCardProps = {
  question: QuizQuestion;
  index: number;
  selected: Letter | undefined;
  graded: ResultItem | undefined; // set after the quiz was submitted
  submitting: boolean;
  reportState: ReportStatus | undefined;
  reporting: boolean; // the "what is wrong?" choices are open
  onSelect: (questionId: string, letter: Letter) => void;
  onStartReport: (questionId: string) => void;
  onCancelReport: () => void;
  onReport: (questionId: string, reason: string) => void;
};

export default function QuestionCard({
  question,
  index,
  selected,
  graded,
  submitting,
  reportState,
  reporting,
  onSelect,
  onStartReport,
  onCancelReport,
  onReport,
}: QuestionCardProps) {
  return (
    <li
      key={question.id}
      className="rounded-2xl border border-neutral-200 bg-white p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-neutral-500">
          Question {index + 1}
        </p>
        <div className="flex items-center gap-2">
          {graded && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                graded.isCorrect
                  ? "bg-emerald-50 text-emerald-700  "
                  : "bg-red-50 text-red-700  "
              }`}
            >
              {graded.isCorrect ? "Correct" : "Incorrect"}
            </span>
          )}
          {question.topic_name && (
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
              {question.topic_name}
            </span>
          )}
        </div>
      </div>

      <h2 className="mt-2 text-sm font-semibold leading-relaxed text-neutral-900">
        {question.question}
      </h2>

      <div
        role="radiogroup"
        aria-label={`Answer options for question ${index + 1}`}
        className="mt-4 space-y-2"
      >
        {LETTERS.map((letter) => {
          const isSelected = selected === letter;
          const isCorrectOption = graded?.correctAnswer === letter;
          const isWrongPick = graded && graded.selectedAnswer === letter && !graded.isCorrect;

          let style =
            "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50   ";

          if (graded) {
            style = isCorrectOption
              ? "border-emerald-300 bg-emerald-50  "
              : isWrongPick
                ? "border-red-300 bg-red-50  "
                : "border-neutral-200 opacity-70 ";
          } else if (isSelected) {
            style =
              "border-indigo-500 bg-indigo-50  ";
          }

          return (
            <button
              key={letter}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={Boolean(graded) || submitting}
              onClick={() => onSelect(question.id, letter)}
              className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition disabled:cursor-default ${style}`}
            >
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-semibold text-neutral-500">
                {letter}
              </span>
              <span className="text-neutral-800">
                {question.options[letter]}
              </span>
            </button>
          );
        })}
      </div>

      {graded && (
        <div className="mt-4 space-y-3 border-t border-neutral-200 pt-4">
          <p className="text-sm text-neutral-700">
            <span className="font-semibold text-neutral-900">
              Correct answer: {graded.correctAnswer}.{" "}
            </span>
            {graded.explanation}
          </p>

          <blockquote className="rounded-lg bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-600">
            <span className="font-medium text-neutral-500">
              Source{graded.sourcePageNumber ? `, page ${graded.sourcePageNumber}` : ""}:
            </span>{" "}
            {graded.evidenceQuote}
          </blockquote>

          <div className="text-xs">
            {reportState === "sent" ? (
              <span className="text-emerald-700">
                Thanks, your report was saved.
              </span>
            ) : reporting ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-neutral-500">What is wrong?</span>
                {REPORT_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onReport(question.id, option.value)}
                    className="rounded-lg border border-neutral-200 px-2.5 py-1 font-medium text-neutral-700 transition hover:bg-neutral-50"
                  >
                    {option.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onCancelReport}
                  className="px-1 text-neutral-500 hover:text-neutral-900"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onStartReport(question.id)}
                  disabled={reportState === "sending"}
                  className="font-medium text-neutral-500 underline-offset-2 transition hover:text-neutral-900 hover:underline disabled:opacity-50"
                >
                  {reportState === "sending" ? "Sending..." : "Report a problem with this question"}
                </button>
                {reportState === "error" && (
                  <span role="alert" className="text-red-600">
                    Could not send the report. Please try again.
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </li>

  );
}
