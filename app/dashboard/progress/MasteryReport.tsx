import Link from "next/link"; // 导入站内链接组件。
import { PracticeButton, TopicCard, TrendChart, StatusBadge, MasteryBar, cardClass } from "./components"; // 导入报告用到的子组件和卡片样式。
import type { MasteryData } from "./types"; // 仅导入掌握度报告数据类型。

type MasteryReportProps = {
  data: MasteryData; // 接口返回的掌握度数据。
  practisingKey: string | null; // 正在生成练习题的主题ID。
  onPractice: (topicId: string) => void; // 点击练习按钮的回调。
};

// 二级标题统一样式：衬线字体。
const sectionTitle = "font-display text-xl font-semibold text-neutral-900";

export default function MasteryReport({ data, practisingKey, onPractice }: MasteryReportProps) {
  const answered = data.totals.answered;

  return (
    <div className="mt-8 space-y-6">
      {/* 第一行：四张统计卡。 */}
      <section aria-label="Summary">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: "Answers", value: String(answered) },
            {
              label: "Accuracy",
              value: data.totals.accuracy === null ? "–" : `${Math.round(data.totals.accuracy * 100)}%`,
            },
            { label: "Need review", value: String(data.review.length) },
            { label: "Mastered", value: String(data.mastered.length) },
          ].map((card) => (
            <div key={card.label} className={cardClass}>
              <p className="text-sm text-neutral-600">{card.label}</p>
              <p className="mt-1 font-display text-4xl font-semibold tracking-tight text-neutral-900">{card.value}</p>
            </div>
          ))}
        </div>
        {data.totals.excludedReported > 0 && (
          <p className="mt-3 text-xs text-neutral-600">
            {data.totals.excludedReported} {data.totals.excludedReported === 1 ? "answer was" : "answers were"} left
            out because you reported the question as having a wrong answer.
          </p>
        )}
        {data.totals.truncated && (
          <p className="mt-2 text-xs text-neutral-600">Only your most recent answers are included.</p>
        )}
      </section>

      {/* 还没有任何答题记录：空状态。 */}
      {answered === 0 && (
        <div className="rounded-2xl border border-dashed border-neutral-300 px-6 py-12 text-center">
          <p className="text-sm font-medium text-neutral-900">No answers yet for this document</p>
          <p className="mt-1 text-sm text-neutral-500">Take a quiz and your progress will appear here.</p>
          <Link
            href="/dashboard/documents"
            className="mt-5 inline-flex h-11 items-center rounded-xl bg-coral-600 px-5 text-sm font-semibold text-white transition hover:bg-coral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 focus-visible:ring-offset-2"
          >
            Go to documents
          </Link>
        </div>
      )}

      {/* 第二行：左边成绩趋势（3/5），右边优先复习（2/5）。 */}
      {answered > 0 && (
        <div className="grid gap-6 lg:grid-cols-5">
          <section aria-labelledby="trend-heading" className={`${cardClass} lg:col-span-3`}>
            <h2 id="trend-heading" className={sectionTitle}>
              Quiz scores over time
            </h2>
            <div className="mt-4">
              {data.history.length >= 2 ? (
                <TrendChart points={data.history} />
              ) : (
                <p className="py-10 text-center text-sm text-neutral-500">
                  Complete at least 2 quizzes to see how your scores change.
                </p>
              )}
            </div>
          </section>

          <section
            aria-labelledby="review-heading"
            className="rounded-2xl border border-coral-200 bg-coral-50 p-6 lg:col-span-2"
          >
            <h2 id="review-heading" className={sectionTitle}>
              Review these first
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              Topics with enough answers that are still weak or being learned, lowest first.
            </p>
            {data.review.length > 0 ? (
              <ul className="mt-4 space-y-3">
                {data.review.map((row) => (
                  <TopicCard key={row.topic} row={row} practisingKey={practisingKey} onPractice={onPractice} />
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-coral-300 bg-white px-4 py-6 text-center text-sm text-neutral-600">
                Nothing urgent. No topic with enough answers is weak or still being learned.
              </p>
            )}
          </section>
        </div>
      )}

      {/* 第三行：所有主题的掌握度，一行一个主题（名称｜进度条｜状态）。 */}
      {data.topics.length > 0 && (
        <section aria-labelledby="overview-heading" className={cardClass}>
          <h2 id="overview-heading" className={sectionTitle}>
            Mastery by topic
          </h2>
          <ul className="mt-2 divide-y divide-neutral-200">
            {[...data.topics]
              .sort(
                (a, b) =>
                  Number(a.status === "insufficient_data") - Number(b.status === "insufficient_data") ||
                  a.mastery - b.mastery
              )
              .map((row) => (
                <li
                  key={row.topic}
                  className="grid min-h-16 grid-cols-[minmax(0,13rem)_1fr_auto] items-center gap-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-neutral-900">{row.topic}</p>
                    <p className="text-xs text-neutral-600">
                      {row.answered} {row.answered === 1 ? "answer" : "answers"} · {row.mastery.toFixed(2)}
                    </p>
                  </div>
                  <MasteryBar
                    value={row.mastery}
                    tendency={row.tendency}
                    faded={row.status === "insufficient_data"}
                    label={`Mastery of ${row.topic}`}
                  />
                  <StatusBadge status={row.status} />
                </li>
              ))}
          </ul>
        </section>
      )}

      {/* 答题太少的主题。 */}
      {data.tentative.length > 0 && (
        <section aria-labelledby="tentative-heading">
          <h2 id="tentative-heading" className={sectionTitle}>
            Needs more practice to confirm
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            These topics have fewer than {data.parameters.minAnswers} answers, so the result is only a first
            impression.
          </p>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {data.tentative.map((row) => (
              <TopicCard key={row.topic} row={row} practisingKey={practisingKey} onPractice={onPractice} />
            ))}
          </ul>
        </section>
      )}

      {/* 还没练过的主题。 */}
      {data.notPractised.length > 0 && (
        <section aria-labelledby="new-heading">
          <h2 id="new-heading" className={sectionTitle}>
            Not practised yet
          </h2>
          <ul className="mt-4 space-y-2">
            {data.notPractised.map((row) => (
              <li key={row.topicId} className={`${cardClass} flex items-center justify-between gap-3 !py-3`}>
                <span className="min-w-0 truncate text-sm font-medium text-neutral-800">{row.topic}</span>
                <PracticeButton
                  topicId={row.topicId}
                  label="Start practising"
                  practisingKey={practisingKey}
                  onPractice={onPractice}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 已掌握的主题：默认折叠。 */}
      {data.mastered.length > 0 && (
        <details className={cardClass}>
          <summary className="cursor-pointer text-sm font-semibold text-neutral-900">
            Mastered topics ({data.mastered.length})
          </summary>
          <ul className="mt-3 space-y-2">
            {data.mastered.map((row) => (
              <li key={row.topic} className="flex items-center justify-between gap-3 text-sm text-neutral-700">
                <span className="min-w-0 truncate">{row.topic}</span>
                <span className="shrink-0 text-xs text-neutral-600">{row.mastery.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* 计算方式说明：默认折叠。 */}
      <details className={cardClass}>
        <summary className="cursor-pointer text-sm font-semibold text-neutral-900">How is mastery calculated?</summary>
        <div className="mt-3 space-y-2 text-sm leading-relaxed text-neutral-600">
          <p>
            For each topic, mastery = {data.parameters.recentWeight} × recent accuracy +{" "}
            {Math.round((1 - data.parameters.recentWeight) * 100) / 100} × overall accuracy. Recent accuracy looks at
            your last {data.parameters.recentWindow} answers on that topic.
          </p>
          <p>
            Below {data.parameters.weakBelow} is Weak, from {data.parameters.weakBelow} up to{" "}
            {data.parameters.masteredFrom} is Learning, and {data.parameters.masteredFrom} or more is Mastered. A topic
            needs at least {data.parameters.minAnswers} answers before it gets one of these labels.
          </p>
          <p>
            These are starting values, not scientifically calibrated thresholds. Answers to questions you reported as
            having a wrong answer are not counted.
          </p>
        </div>
      </details>
    </div>
  );
}
