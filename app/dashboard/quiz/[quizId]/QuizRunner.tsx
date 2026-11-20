"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Spinner from "@/app/components/Spinner";

import QuestionCard from "./QuestionCard";
import type { Letter, LoadedQuiz, ReportStatus, SubmitResult } from "./types";

const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50  ";

const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-lg border border-neutral-200 px-5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50   ";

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
        <div className="h-8 w-64 rounded-lg bg-neutral-200" />
        <div className="h-4 w-40 rounded bg-neutral-200" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-44 rounded-2xl bg-neutral-200" />
        ))}
      </div>
    );
  }

  if (loadError || !quiz) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center">
        <p role="alert" className="text-sm font-medium text-red-700">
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
      <div className="rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center">
        <p className="text-sm font-medium text-neutral-900">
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
        className="text-sm text-neutral-500 transition hover:text-neutral-900"
      >
        &larr; {backLabel}
      </Link>

      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-neutral-900">
        {quiz.title}
      </h1>
      <p className="mt-1.5 text-sm text-neutral-500">
        {total} {total === 1 ? "question" : "questions"} generated by AI from your document.
      </p>

      {typeof quiz.requested_count === "number" && total < quiz.requested_count && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          You asked for {quiz.requested_count} questions, but only {total} could be generated
          this time (the AI service was slow or unavailable). You can still take this quiz, or
          generate a new one from the documents page.
        </p>
      )}

      {result ? (
        <section
          aria-label="Quiz result"
          className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-neutral-500">Your score</p>
              <p className="mt-1 text-4xl font-semibold tracking-tight text-neutral-900">
                {result.correctAnswers} / {result.totalQuestions}
                <span className="ml-3 text-lg font-medium text-neutral-500">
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

          <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            AI-generated questions can contain mistakes. Check the source excerpt under each
            question, and report anything that looks wrong.
          </p>
        </section>
      ) : (
        <div className="mt-6">
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span>
              {answeredCount} of {total} answered
            </span>
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={answeredCount}
            aria-label="Questions answered"
          >
            <div
              className="h-full rounded-full bg-indigo-600 transition-all"
              style={{ width: `${(answeredCount / total) * 100}%` }}
            />
          </div>
        </div>
      )}

      <ol className="mt-6 space-y-4">
        {quiz.questions.map((question, index) => (
          <QuestionCard
            key={question.id}
            question={question}
            index={index}
            selected={answers[question.id]}
            graded={resultById.get(question.id)}
            submitting={submitting}
            reportState={reportStatus[question.id]}
            reporting={reportingId === question.id}
            onSelect={selectAnswer}
            onStartReport={setReportingId}
            onCancelReport={() => setReportingId(null)}
            onReport={handleReport}
          />
        ))}
      </ol>

      {!result && (
        <div className="mt-6 flex flex-col items-end gap-3">
          {submitError && (
            <p
              role="alert"
              className="w-full rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {submitError}
            </p>
          )}

          <div className="flex items-center gap-3">
            {!allAnswered && (
              <span className="text-xs text-neutral-500">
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
