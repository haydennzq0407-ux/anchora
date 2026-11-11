"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Spinner from "@/app/components/Spinner";

type Letter = "A" | "B" | "C" | "D";

const LETTERS: Letter[] = ["A", "B", "C", "D"];

type QuizQuestion = {
  id: string;
  position: number;
  topic_name: string | null;
  question: string;
  options: Record<Letter, string>;
};

type LoadedQuiz = {
  id: string;
  title: string;
  document_id: string;
  requested_count?: number;
  questions: QuizQuestion[];
};

type ResultItem = {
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

type SubmitResult = {
  attemptId: string;
  correctAnswers: number;
  totalQuestions: number;
  scorePercent: number;
  results: ResultItem[];
};

type ReportStatus = "sending" | "sent" | "error";

const REPORT_OPTIONS = [
  { value: "wrong_answer", label: "The answer is wrong" },
  { value: "unclear", label: "The question is unclear" },
  { value: "off_topic", label: "Not from my material" },
  { value: "other", label: "Other problem" },
] as const;

const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400";

const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-lg border border-neutral-200 px-5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800";

export default function QuizRunner({ quizId }: { quizId: string }) {
  const [quiz, setQuiz] = useState<LoadedQuiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [answers, setAnswers] = useState<Record<string, Letter>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<SubmitResult | null>(null);

  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportStatus, setReportStatus] = useState<Record<string, ReportStatus>>({});

  // 开始作答的时间，提交时一起发给服务器，用来统计作答时长。
  // 在 effect 里设置而不是渲染时设置，避免渲染阶段读取当前时间。
  const startedAtRef = useRef<string | null>(null);

  // Where the student came from decides where "Done" and the back links lead
  const fromChat = useSearchParams()?.get("from") === "chat";
  const backHref = fromChat ? "/dashboard/chat" : "/dashboard/documents";
  const backLabel = fromChat ? "Back to chat" : "Back to documents";

  useEffect(() => {
    let cancelled = false;

    async function loadQuiz() {
      try {
        const response = await fetch(`/api/quiz/${quizId}`);
        const data = await response.json().catch(() => null);

        if (cancelled) return;

        if (!response.ok || !data?.quiz) {
          setLoadError(data?.error || "Unable to load this quiz.");
          return;
        }

        setQuiz(data.quiz);
        // Keep the original start time if this page is hidden and shown again
        startedAtRef.current ??= new Date().toISOString();
      } catch (error) {
        console.error(error);
        if (!cancelled) setLoadError("Unable to load this quiz.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadQuiz();

    return () => {
      cancelled = true;
    };
  }, [quizId]);

  function selectAnswer(questionId: string, letter: Letter) {
    if (result || submitting) return;
    setAnswers((current) => ({ ...current, [questionId]: letter }));
  }

  async function handleSubmit() {
    if (!quiz || submitting || result) return;

    setSubmitting(true);
    setSubmitError("");

    try {
      const response = await fetch("/api/quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quizId: quiz.id,
          startedAt: startedAtRef.current ?? undefined,
          answers: quiz.questions.map((q) => ({
            questionId: q.id,
            answer: answers[q.id],
          })),
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.results) {
        setSubmitError(data?.error || "Failed to submit your answers.");
        return;
      }

      setResult(data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      console.error(error);
      setSubmitError("Failed to submit your answers.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleTryAgain() {
    setAnswers({});
    setResult(null);
    setSubmitError("");
    setReportingId(null);
    startedAtRef.current = new Date().toISOString();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleReport(questionId: string, reason: string) {
    setReportingId(null);
    setReportStatus((current) => ({ ...current, [questionId]: "sending" }));

    try {
      const response = await fetch("/api/quiz/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, reason }),
      });

      setReportStatus((current) => ({
        ...current,
        [questionId]: response.ok ? "sent" : "error",
      }));
    } catch (error) {
      console.error(error);
      setReportStatus((current) => ({ ...current, [questionId]: "error" }));
    }
  }

  // ---------- loading / error states ----------

  if (loading) {
    return (
      <div className="animate-pulse space-y-3" aria-busy="true" aria-label="Loading quiz">
        <div className="h-8 w-64 rounded-lg bg-neutral-200 dark:bg-neutral-800" />
        <div className="h-4 w-40 rounded bg-neutral-200 dark:bg-neutral-800" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-44 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
        ))}
      </div>
    );
  }

  if (loadError || !quiz) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center dark:border-red-900/50 dark:bg-red-950/40">
        <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
          {loadError || "Unable to load this quiz."}
        </p>
        <Link href={backHref} className={`${secondaryButton} mt-5`}>
          {backLabel}
        </Link>
      </div>
    );
  }

  if (quiz.questions.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center dark:border-neutral-700">
        <p className="text-sm font-medium text-neutral-900 dark:text-neutral-50">
          This quiz has no questions.
        </p>
        <Link href={backHref} className={`${secondaryButton} mt-5`}>
          {backLabel}
        </Link>
      </div>
    );
  }

  // ---------- main view ----------

  const total = quiz.questions.length;
  const answeredCount = quiz.questions.filter((q) => answers[q.id]).length;
  const allAnswered = answeredCount === total;
  const resultById = new Map((result?.results ?? []).map((r) => [r.questionId, r]));

  return (
    <div>
      <Link
        href={backHref}
        className="text-sm text-neutral-500 transition hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-50"
      >
        &larr; {backLabel}
      </Link>

      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
        {quiz.title}
      </h1>
      <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
        {total} {total === 1 ? "question" : "questions"} generated by AI from your document.
      </p>

      {typeof quiz.requested_count === "number" && total < quiz.requested_count && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
        >
          You asked for {quiz.requested_count} questions, but only {total} could be generated
          this time (the AI service was slow or unavailable). You can still take this quiz, or
          generate a new one from the documents page.
        </p>
      )}

      {result ? (
        <section
          aria-label="Quiz result"
          className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900/50"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-neutral-500 dark:text-neutral-400">Your score</p>
              <p className="mt-1 text-4xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
                {result.correctAnswers} / {result.totalQuestions}
                <span className="ml-3 text-lg font-medium text-neutral-500 dark:text-neutral-400">
                  {result.scorePercent}%
                </span>
              </p>
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={handleTryAgain} className={primaryButton}>
                Try again
              </button>
              <Link href={backHref} className={secondaryButton}>
                Done
              </Link>
            </div>
          </div>

          <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
            AI-generated questions can contain mistakes. Check the source excerpt under each
            question, and report anything that looks wrong.
          </p>
        </section>
      ) : (
        <div className="mt-6">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>
              {answeredCount} of {total} answered
            </span>
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={answeredCount}
            aria-label="Questions answered"
          >
            <div
              className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
              style={{ width: `${(answeredCount / total) * 100}%` }}
            />
          </div>
        </div>
      )}

      <ol className="mt-6 space-y-4">
        {quiz.questions.map((question, index) => {
          const graded = resultById.get(question.id);
          const selected = answers[question.id];
          const reportState = reportStatus[question.id];

          return (
            <li
              key={question.id}
              className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900/50"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Question {index + 1}
                </p>
                <div className="flex items-center gap-2">
                  {graded && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        graded.isCorrect
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                      }`}
                    >
                      {graded.isCorrect ? "Correct" : "Incorrect"}
                    </span>
                  )}
                  {question.topic_name && (
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                      {question.topic_name}
                    </span>
                  )}
                </div>
              </div>

              <h2 className="mt-2 text-sm font-semibold leading-relaxed text-neutral-900 dark:text-neutral-50">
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
                    "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:border-neutral-700 dark:hover:bg-neutral-800/50";

                  if (graded) {
                    style = isCorrectOption
                      ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30"
                      : isWrongPick
                        ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/30"
                        : "border-neutral-200 opacity-70 dark:border-neutral-800";
                  } else if (isSelected) {
                    style =
                      "border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-500/10";
                  }

                  return (
                    <button
                      key={letter}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={Boolean(graded) || submitting}
                      onClick={() => selectAnswer(question.id, letter)}
                      className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition disabled:cursor-default ${style}`}
                    >
                      <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                        {letter}
                      </span>
                      <span className="text-neutral-800 dark:text-neutral-200">
                        {question.options[letter]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {graded && (
                <div className="mt-4 space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                  <p className="text-sm text-neutral-700 dark:text-neutral-300">
                    <span className="font-semibold text-neutral-900 dark:text-neutral-50">
                      Correct answer: {graded.correctAnswer}.{" "}
                    </span>
                    {graded.explanation}
                  </p>

                  <blockquote className="rounded-lg bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-600 dark:bg-neutral-800/50 dark:text-neutral-400">
                    <span className="font-medium text-neutral-500 dark:text-neutral-400">
                      Source{graded.sourcePageNumber ? `, page ${graded.sourcePageNumber}` : ""}:
                    </span>{" "}
                    {graded.evidenceQuote}
                  </blockquote>

                  <div className="text-xs">
                    {reportState === "sent" ? (
                      <span className="text-emerald-700 dark:text-emerald-300">
                        Thanks, your report was saved.
                      </span>
                    ) : reportingId === question.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-neutral-500 dark:text-neutral-400">What is wrong?</span>
                        {REPORT_OPTIONS.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => handleReport(question.id, option.value)}
                            className="rounded-lg border border-neutral-200 px-2.5 py-1 font-medium text-neutral-700 transition hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                          >
                            {option.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setReportingId(null)}
                          className="px-1 text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setReportingId(question.id)}
                          disabled={reportState === "sending"}
                          className="font-medium text-neutral-500 underline-offset-2 transition hover:text-neutral-900 hover:underline disabled:opacity-50 dark:text-neutral-400 dark:hover:text-neutral-50"
                        >
                          {reportState === "sending" ? "Sending..." : "Report a problem with this question"}
                        </button>
                        {reportState === "error" && (
                          <span role="alert" className="text-red-600 dark:text-red-400">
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
        })}
      </ol>

      {!result && (
        <div className="mt-6 flex flex-col items-end gap-3">
          {submitError && (
            <p
              role="alert"
              className="w-full rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              {submitError}
            </p>
          )}

          <div className="flex items-center gap-3">
            {!allAnswered && (
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                Answer all questions to submit.
              </span>
            )}
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!allAnswered || submitting}
              className={primaryButton}
            >
              {submitting && <Spinner className="h-4 w-4" />}
              {submitting ? "Submitting..." : "Submit answers"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
