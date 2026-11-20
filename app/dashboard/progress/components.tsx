import Spinner from "@/app/components/Spinner";
import type { HistoryPoint, Status, Tendency, TopicRow } from "./types";

const STATUS_STYLE: Record<Status, { label: string; badge: string }> = {
  weak: {
    label: "Weak",
    badge: "bg-red-50 text-red-700  ",
  },
  learning: {
    label: "Learning",
    badge: "bg-amber-50 text-amber-700  ",
  },
  mastered: {
    label: "Mastered",
    badge: "bg-emerald-50 text-emerald-700  ",
  },
  insufficient_data: {
    label: "Not enough data",
    badge: "bg-neutral-100 text-neutral-600  ",
  },
};

const BAR_COLOR: Record<Tendency, string> = {
  weak: "bg-red-500",
  learning: "bg-amber-500",
  mastered: "bg-emerald-500",
};

const primaryButton =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50  ";

export const cardClass =
  "rounded-2xl border border-neutral-200 bg-white p-4  ";

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[status].badge}`}
    >
      {STATUS_STYLE[status].label}
    </span>
  );
}

export function MasteryBar({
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
      className="h-2 overflow-hidden rounded-full bg-neutral-200"
    >
      <div
        className={`h-full rounded-full ${BAR_COLOR[tendency]} ${faded ? "opacity-40" : ""}`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

export type PracticeProps = {
  practisingKey: string | null;
  onPractice: (topicId: string) => void;
};

export function PracticeButton({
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

export function TopicCard({ row, practisingKey, onPractice }: PracticeProps & { row: TopicRow }) {
  return (
    <li className={cardClass}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-neutral-900">
            {row.topic}
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500">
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

      <p className="mt-3 text-xs leading-relaxed text-neutral-600">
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
          <p className="text-xs text-neutral-500">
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

export function TrendChart({ points }: { points: HistoryPoint[] }) {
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
            className="stroke-neutral-200"
          />
          <text
            x={left - 6}
            y={y(value) + 4}
            textAnchor="end"
            className="fill-neutral-500 text-[10px]"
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
        className="stroke-indigo-500"
      />

      {points.map((p, i) => (
        <circle
          key={p.attemptId}
          cx={x(i)}
          cy={y(p.scorePercent)}
          r={3.5}
          className="fill-indigo-500"
        >
          <title>{`${formatDate(p.completedAt)}: ${p.scorePercent}% (${p.correct}/${p.total})`}</title>
        </circle>
      ))}

      <text x={left} y={H - 6} className="fill-neutral-500 text-[10px]">
        {formatDate(first.completedAt)}
      </text>
      <text
        x={W - right}
        y={H - 6}
        textAnchor="end"
        className="fill-neutral-500 text-[10px]"
      >
        {formatDate(last.completedAt)}
      </text>
    </svg>
  );
}
