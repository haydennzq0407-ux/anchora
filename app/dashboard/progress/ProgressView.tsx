"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/app/components/Spinner";

// How many questions a "Practice this topic" quiz has
const PRACTICE_QUESTION_COUNT = 5;

type Status = "weak" | "learning" | "mastered" | "insufficient_data";
type Tendency = "weak" | "learning" | "mastered";

type TopicRow = {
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

type NotPractisedTopic = { topic: string; topicId: string };

type HistoryPoint = {
  attemptId: string;
  completedAt: string;
  correct: number;
  total: number;
  scorePercent: number;
};

type MasteryData = {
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

type DocumentOption = { id: string; title: string };

const STATUS_STYLE: Record<Status, { label: string; badge: string }> = {
  weak: {
    label: "Weak",
    badge: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  },
  learning: {
    label: "Learning",
    badge: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  },
  mastered: {
    label: "Mastered",
    badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  },
  insufficient_data: {
    label: "Not enough data",
    badge: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300",
  },
};

const BAR_COLOR: Record<Tendency, string> = {
  weak: "bg-red-500",
  learning: "bg-amber-500",
  mastered: "bg-emerald-500",
};

const primaryButton =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400";

const cardClass =
  "rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50";

function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[status].badge}`}
    >
      {STATUS_STYLE[status].label}
    </span>
  );
}

function MasteryBar({
  value,
  tendency,
  faded,
  label,
}: {
  value: number;
  tendency: Tendency;
  faded?: boolean;
  label: string;
}) {
  const width = value > 0 ? Math.max(value * 100, 2) : 0;

  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={value}
      className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
    >
      <div
        className={`h-full rounded-full ${BAR_COLOR[tendency]} ${faded ? "opacity-40" : ""}`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

type PracticeProps = {
  practisingKey: string | null;
  onPractice: (topicId: string) => void;
};

function PracticeButton({
  topicId,
  label,
  practisingKey,
  onPractice,
}: PracticeProps & { topicId: string; label: string }) {
  const isThis = practisingKey === topicId;

  return (
    <button
      type="button"
      onClick={() => onPractice(topicId)}
      disabled={practisingKey !== null}
      className={primaryButton}
    >
      {isThis && <Spinner className="h-3.5 w-3.5" />}
      {isThis ? "Generating..." : label}
    </button>
  );
}

function TopicCard({ row, practisingKey, onPractice }: PracticeProps & { row: TopicRow }) {
  return (
    <li className={cardClass}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-50">
            {row.topic}
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            {row.answered} {row.answered === 1 ? "answer" : "answers"} · mastery{" "}
            {row.mastery.toFixed(2)}
          </p>
        </div>
        <StatusBadge status={row.status} />
      </div>

      <div className="mt-3">
        <MasteryBar
          value={row.mastery}
          tendency={row.tendency}
          faded={row.status === "insufficient_data"}
          label={`Mastery of ${row.topic}`}
        />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
        {row.explanation}
      </p>

      <div className="mt-3">
        {row.topicId ? (
          <PracticeButton
            topicId={row.topicId}
            label="Practice this topic"
            practisingKey={practisingKey}
            onPractice={onPractice}
          />
        ) : (
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            This topic no longer exists because the document was processed again.
          </p>
        )}
      </div>
    </li>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function TrendChart({ points }: { points: HistoryPoint[] }) {
  const W = 600;
  const H = 180;
  const left = 38;
  const right = 12;
  const top = 12;
  const bottom = 26;

  const x = (i: number) =>
    left + (i * (W - left - right)) / Math.max(points.length - 1, 1);
  const y = (percent: number) => top + (1 - percent / 100) * (H - top - bottom);

  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(p.scorePercent).toFixed(1)}`)
    .join(" ");

  const first = points[0];
  const last = points[points.length - 1];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Quiz score over your last ${points.length} quizzes, from ${first.scorePercent}% to ${last.scorePercent}%`}
      className="h-auto w-full"
    >
      {[0, 50, 100].map((value) => (
        <g key={value}>
          <line
            x1={left}
            x2={W - right}
            y1={y(value)}
            y2={y(value)}
            className="stroke-neutral-200 dark:stroke-neutral-800"
          />
          <text
            x={left - 6}
            y={y(value) + 4}
            textAnchor="end"
            className="fill-neutral-500 text-[10px] dark:fill-neutral-400"
          >
            {value}%
          </text>
        </g>
      ))}

      <path
        d={path}
        fill="none"
        strokeWidth={2}
        strokeLinejoin="round"
        className="stroke-indigo-500 dark:stroke-indigo-400"
      />

      {points.map((p, i) => (
        <circle
          key={p.attemptId}
          cx={x(i)}
          cy={y(p.scorePercent)}
          r={3.5}
          className="fill-indigo-500 dark:fill-indigo-400"
        >
          <title>{`${formatDate(p.completedAt)}: ${p.scorePercent}% (${p.correct}/${p.total})`}</title>
        </circle>
      ))}

      <text x={left} y={H - 6} className="fill-neutral-500 text-[10px] dark:fill-neutral-400">
        {formatDate(first.completedAt)}
      </text>
      <text
        x={W - right}
        y={H - 6}
        textAnchor="end"
        className="fill-neutral-500 text-[10px] dark:fill-neutral-400"
      >
        {formatDate(last.completedAt)}
      </text>
    </svg>
  );
}

export default function ProgressView() {
  const [documents, setDocuments] = useState<DocumentOption[] | null>(null);
  const [documentsError, setDocumentsError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [data, setData] = useState<MasteryData | null>(null);
  const [dataError, setDataError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [practisingKey, setPractisingKey] = useState<string | null>(null);
  const [practiceError, setPracticeError] = useState("");

  const router = useRouter();
  const supabase = createClient();

  // Identifies the current practice request. It is bumped when the page is hidden, so a
  // request that finishes later does not navigate away from whatever page the user is on.
  const runRef = useRef(0);

  // With cacheComponents, Next.js keeps this page mounted but hidden (React Activity) while the
  // user is on another route. Reset the temporary state when the page is hidden; the data
  // itself is refreshed by the effects below when the page is shown again.
  useLayoutEffect(() => {
    return () => {
      runRef.current += 1;
      setPractisingKey(null);
      setPracticeError("");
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
        // Keep the current choice if it still exists, otherwise pick the newest document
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

  // Load the mastery data of the selected document. The old data stays on screen while it
  // refreshes, so coming back from a quiz does not flash a loading skeleton.
  useEffect(() => {
    if (!selectedId) return;

    let cancelled = false;

    async function loadMastery() {
      try {
        setDataError("");

        const response = await fetch(`/api/mastery?documentId=${selectedId}`);
        const result = await response.json().catch(() => null);

        if (cancelled) return;

        if (!response.ok || !result?.success) {
          setDataError(result?.error || "Failed to load your progress.");
          return;
        }

        setData(result);
      } catch (error) {
        console.error(error);
        if (!cancelled) setDataError("Failed to load your progress.");
      }
    }

    loadMastery();

    return () => {
      cancelled = true;
    };
  }, [selectedId, reloadKey]);

  async function handlePractice(topicId: string) {
    if (!selectedId || practisingKey) return;

    const run = ++runRef.current;
    let navigating = false;

    try {
      setPractisingKey(topicId);
      setPracticeError("");

      const response = await fetch("/api/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: selectedId,
          topicId,
          count: PRACTICE_QUESTION_COUNT,
        }),
      });

      const result = await response.json().catch(() => null);

      // The user left this page while the quiz was being generated
      if (run !== runRef.current) return;

      if (!response.ok || !result?.quiz?.id) {
        setPracticeError(result?.error || "Failed to generate the quiz.");
        return;
      }

      // Stay in the "generating" state while the next page loads
      navigating = true;
      router.push(`/dashboard/quiz/${result.quiz.id}`);
    } catch (error) {
      console.error(error);
      if (run === runRef.current) setPracticeError("Failed to generate the quiz.");
    } finally {
      if (!navigating && run === runRef.current) {
        setPractisingKey(null);
      }
    }
  }

  // ---------- render ----------

  const ready = data !== null && data.documentId === selectedId;
  const selectedTitle = documents?.find((d) => d.id === selectedId)?.title;
  const practisingName =
    data?.topics.find((t) => t.topicId === practisingKey)?.topic ??
    data?.notPractised.find((t) => t.topicId === practisingKey)?.topic;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
            Progress
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
            See which topics you have mastered and which need more practice.
          </p>
        </div>

        {documents && documents.length > 1 && (
          <select
            aria-label="Document"
            value={selectedId ?? ""}
            onChange={(event) => setSelectedId(event.target.value)}
            className="h-9 max-w-xs rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300"
          >
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        )}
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

      {practiceError && (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {practiceError}
        </p>
      )}

      {practisingKey && (
        <p
          role="status"
          className="mt-6 flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300"
        >
          <Spinner className="h-4 w-4" />
          Generating a {PRACTICE_QUESTION_COUNT}-question quiz{practisingName ? ` on ${practisingName}` : ""}.
          This can take a minute or more, please keep this page open.
        </p>
      )}

      {documents === null && !documentsError && (
        <div className="mt-8 space-y-3 animate-pulse" aria-busy="true" aria-label="Loading">
          <div className="h-24 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-48 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
        </div>
      )}

      {documents && documents.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center dark:border-neutral-700">
          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-50">
            No processed documents yet
          </p>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Upload a document and take a quiz to see your progress here.
          </p>
          <Link
            href="/dashboard/upload"
            className="mt-5 inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            Upload a document
          </Link>
        </div>
      )}

      {selectedId && dataError && (
        <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center dark:border-red-900/50 dark:bg-red-950/40">
          <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
            {dataError}
          </p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-4 inline-flex h-9 items-center rounded-lg border border-red-200 px-4 text-sm font-medium text-red-700 transition hover:bg-red-100 dark:border-red-900/50 dark:text-red-300 dark:hover:bg-red-950/60"
          >
            Try again
          </button>
        </div>
      )}

      {selectedId && !ready && !dataError && (
        <div className="mt-8 space-y-3 animate-pulse" aria-busy="true" aria-label="Loading progress">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
            ))}
          </div>
          <div className="h-56 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
        </div>
      )}

      {ready && data && (
        <div className="mt-8 space-y-10">
          {/* ---------- summary ---------- */}
          <section aria-label="Summary">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Answers", value: String(data.totals.answered) },
                {
                  label: "Accuracy",
                  value:
                    data.totals.accuracy === null
                      ? "–"
                      : `${Math.round(data.totals.accuracy * 100)}%`,
                },
                { label: "Need review", value: String(data.review.length) },
                { label: "Mastered", value: String(data.mastered.length) },
              ].map((card) => (
                <div key={card.label} className={cardClass}>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">{card.label}</p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
                    {card.value}
                  </p>
                </div>
              ))}
            </div>

            {data.totals.excludedReported > 0 && (
              <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
                {data.totals.excludedReported}{" "}
                {data.totals.excludedReported === 1 ? "answer was" : "answers were"} left out because
                you reported the question as having a wrong answer.
              </p>
            )}

            {data.totals.truncated && (
              <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                Only your most recent answers are included.
              </p>
            )}
          </section>

          {/* ---------- empty state ---------- */}
          {data.totals.answered === 0 && (
            <div className="rounded-2xl border border-dashed border-neutral-300 px-6 py-12 text-center dark:border-neutral-700">
              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-50">
                No answers yet for this document
              </p>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Take a quiz and your progress will appear here.
              </p>
              <Link
                href="/dashboard/documents"
                className="mt-5 inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                Go to documents
              </Link>
            </div>
          )}

          {/* ---------- all topics ---------- */}
          {data.topics.length > 0 && (
            <section aria-labelledby="overview-heading">
              <h2
                id="overview-heading"
                className="text-base font-semibold text-neutral-900 dark:text-neutral-50"
              >
                All topics
              </h2>
              <ul className="mt-4 space-y-3">
                {/* Topics with enough data first (lowest mastery first); tentative ones go last */}
                {[...data.topics]
                  .sort(
                    (a, b) =>
                      Number(a.status === "insufficient_data") -
                        Number(b.status === "insufficient_data") || a.mastery - b.mastery
                  )
                  .map((row) => (
                    <li key={row.topic}>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate text-neutral-800 dark:text-neutral-200">
                          {row.topic}
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="text-xs text-neutral-500 dark:text-neutral-400">
                            {row.answered} {row.answered === 1 ? "answer" : "answers"} ·{" "}
                            {row.mastery.toFixed(2)}
                          </span>
                          <StatusBadge status={row.status} />
                        </span>
                      </div>
                      <div className="mt-1.5">
                        <MasteryBar
                          value={row.mastery}
                          tendency={row.tendency}
                          faded={row.status === "insufficient_data"}
                          label={`Mastery of ${row.topic}`}
                        />
                      </div>
                    </li>
                  ))}
              </ul>
            </section>
          )}

          {/* ---------- review ---------- */}
          {data.totals.answered > 0 && (
            <section aria-labelledby="review-heading">
              <h2
                id="review-heading"
                className="text-base font-semibold text-neutral-900 dark:text-neutral-50"
              >
                Review these first
              </h2>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Topics with enough answers that are still weak or being learned, lowest first.
              </p>
              {data.review.length > 0 ? (
                <ul className="mt-4 grid gap-3 md:grid-cols-2">
                  {data.review.map((row) => (
                    <TopicCard key={row.topic} row={row} practisingKey={practisingKey} onPractice={handlePractice} />
                  ))}
                </ul>
              ) : (
                <p className="mt-4 rounded-2xl border border-dashed border-neutral-300 px-4 py-6 text-center text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
                  Nothing urgent. No topic with enough answers is weak or still being learned.
                </p>
              )}
            </section>
          )}

          {/* ---------- tentative ---------- */}
          {data.tentative.length > 0 && (
            <section aria-labelledby="tentative-heading">
              <h2
                id="tentative-heading"
                className="text-base font-semibold text-neutral-900 dark:text-neutral-50"
              >
                Needs more practice to confirm
              </h2>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                These topics have fewer than {data.parameters.minAnswers} answers, so the result is
                only a first impression.
              </p>
              <ul className="mt-4 grid gap-3 md:grid-cols-2">
                {data.tentative.map((row) => (
                  <TopicCard key={row.topic} row={row} practisingKey={practisingKey} onPractice={handlePractice} />
                ))}
              </ul>
            </section>
          )}

          {/* ---------- not practised ---------- */}
          {data.notPractised.length > 0 && (
            <section aria-labelledby="new-heading">
              <h2
                id="new-heading"
                className="text-base font-semibold text-neutral-900 dark:text-neutral-50"
              >
                Not practised yet
              </h2>
              <ul className="mt-4 space-y-2">
                {data.notPractised.map((row) => (
                  <li
                    key={row.topicId}
                    className={`${cardClass} flex items-center justify-between gap-3 !py-3`}
                  >
                    <span className="min-w-0 truncate text-sm text-neutral-800 dark:text-neutral-200">
                      {row.topic}
                    </span>
                    <PracticeButton
                      topicId={row.topicId}
                      label="Start practising"
                      practisingKey={practisingKey}
                      onPractice={handlePractice}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ---------- mastered ---------- */}
          {data.mastered.length > 0 && (
            <details className={cardClass}>
              <summary className="cursor-pointer text-sm font-semibold text-neutral-900 dark:text-neutral-50">
                Mastered topics ({data.mastered.length})
              </summary>
              <ul className="mt-3 space-y-2">
                {data.mastered.map((row) => (
                  <li
                    key={row.topic}
                    className="flex items-center justify-between gap-3 text-sm text-neutral-700 dark:text-neutral-300"
                  >
                    <span className="min-w-0 truncate">{row.topic}</span>
                    <span className="shrink-0 text-xs text-neutral-500 dark:text-neutral-400">
                      {row.mastery.toFixed(2)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {/* ---------- trend ---------- */}
          {data.totals.answered > 0 && (
            <section aria-labelledby="trend-heading">
              <h2
                id="trend-heading"
                className="text-base font-semibold text-neutral-900 dark:text-neutral-50"
              >
                Quiz scores over time
              </h2>
              <div className={`${cardClass} mt-4`}>
                {data.history.length >= 2 ? (
                  <TrendChart points={data.history} />
                ) : (
                  <p className="py-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    Complete at least 2 quizzes to see how your scores change.
                  </p>
                )}
              </div>
            </section>
          )}

          {/* ---------- how it works ---------- */}
          <details className={cardClass}>
            <summary className="cursor-pointer text-sm font-semibold text-neutral-900 dark:text-neutral-50">
              How is mastery calculated?
            </summary>
            <div className="mt-3 space-y-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              <p>
                For each topic, mastery = {data.parameters.recentWeight} × recent accuracy +{" "}
                {Math.round((1 - data.parameters.recentWeight) * 100) / 100} × overall accuracy. Recent
                accuracy looks at your last {data.parameters.recentWindow} answers on that topic.
              </p>
              <p>
                Below {data.parameters.weakBelow} is Weak, from {data.parameters.weakBelow} up to{" "}
                {data.parameters.masteredFrom} is Learning, and {data.parameters.masteredFrom} or
                more is Mastered. A topic needs at least {data.parameters.minAnswers} answers before
                it gets one of these labels.
              </p>
              <p>
                These are starting values, not scientifically calibrated thresholds. Answers to
                questions you reported as having a wrong answer are not counted.
              </p>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
