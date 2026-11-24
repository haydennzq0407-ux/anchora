import Link from "next/link"; // 导入站内链接组件。
import { PracticeButton, TopicCard, TrendChart, StatusBadge, MasteryBar, cardClass } from "./components"; // 导入报告内可复用展示组件和卡片样式。
import type { MasteryData } from "./types"; // 仅导入掌握度报告数据类型。

type MasteryReportProps = { // 报告组件的props结构。
  data: MasteryData;
  practisingKey: string | null;
  onPractice: (topicId: string) => void;
};

export default function MasteryReport({ data, practisingKey, onPractice }: MasteryReportProps) { // 默认导出报告组件；解构数据和练习回调。
  return ( // 返回统计、主题列表、趋势图和算法说明。
      <div className="mt-8 space-y-10">{/* 根容器上边距8，子区块纵向间距10。 */}
        {/* ---------- summary ---------- */}
        <section aria-label="Summary">{/* section语义分区；aria-label提供读屏名称。 */}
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
            ].map((card) => ( // map逐项生成四张统计卡片。
              <div key={card.label} className={cardClass}>
                <p className="text-xs text-neutral-500">{card.label}</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-neutral-900">
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          {data.totals.excludedReported > 0 && ( // 被报告题数大于0时解释排除原因。
            <p className="mt-3 text-xs text-neutral-500">
              {data.totals.excludedReported}{" "}
              {data.totals.excludedReported === 1 ? "answer was" : "answers were"} left out because
              you reported the question as having a wrong answer.
            </p>
          )}

          {data.totals.truncated && ( // 数据达到读取上限时显示截断提示。
            <p className="mt-2 text-xs text-neutral-500">
              Only your most recent answers are included.
            </p>
          )}
        </section>

        {/* ---------- empty state ---------- */}
        {data.totals.answered === 0 && ( // 没有答题时显示空状态。
          <div className="rounded-2xl border border-dashed border-neutral-300 px-6 py-12 text-center">
            <p className="text-sm font-medium text-neutral-900">
              No answers yet for this document
            </p>
            <p className="mt-1 text-sm text-neutral-500">
              Take a quiz and your progress will appear here.
            </p>
            <Link
              href="/dashboard/documents"
              className="mt-5 inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500"
            >{/* href指向文档入口；className设主要按钮样式。 */}
              Go to documents
            </Link>
          </div>
        )}

        {/* ---------- all topics ---------- */}
        {data.topics.length > 0 && ( // 有主题数据时显示全部主题。
          <section aria-labelledby="overview-heading">
            <h2
              id="overview-heading"
              className="text-base font-semibold text-neutral-900"
            >
              All topics
            </h2>
            <ul className="mt-4 space-y-3">{/* ul无序列表；mt-4顶部间距；space-y-3行间距。 */}
              {/* Topics with enough data first (lowest mastery first); tentative ones go last */}
              {[...data.topics] // ...先复制，避免sort原地修改data.topics。
                .sort( // 先让正式数据靠前，再按掌握度低到高排序。
                  (a, b) =>
                    Number(a.status === "insufficient_data") -
                      Number(b.status === "insufficient_data") || a.mastery - b.mastery
                )
                .map((row) => ( // map每个主题行生成列表项。
                  <li key={row.topic}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-neutral-800">
                        {row.topic}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-xs text-neutral-500">
                          {row.answered} {row.answered === 1 ? "answer" : "answers"} ·{" "}
                          {row.mastery.toFixed(2)}
                        </span>
                        <StatusBadge status={row.status} />{/* 按正式status显示状态徽章。 */}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <MasteryBar
                        value={row.mastery}
                        tendency={row.tendency}
                        faded={row.status === "insufficient_data"}
                        label={`Mastery of ${row.topic}`}
                      />{/* 按掌握度显示条形图；数据不足时淡化。 */}
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        )}

        {/* ---------- review ---------- */}
        {data.totals.answered > 0 && ( // 有作答记录时显示待复习主题区。
          <section aria-labelledby="review-heading">
            <h2
              id="review-heading"
              className="text-base font-semibold text-neutral-900"
            >
              Review these first
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              Topics with enough answers that are still weak or being learned, lowest first.
            </p>
            {data.review.length > 0 ? ( // 有待复习主题时显示卡片网格。
              <ul className="mt-4 grid gap-3 md:grid-cols-2">
                {data.review.map((row) => ( // 遍历需要复习的主题。
                  <TopicCard key={row.topic} row={row} practisingKey={practisingKey} onPractice={onPractice} />
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-2xl border border-dashed border-neutral-300 px-4 py-6 text-center text-sm text-neutral-500">
                Nothing urgent. No topic with enough answers is weak or still being learned.
              </p>
            )}
          </section>
        )}

        {/* ---------- tentative ---------- */}
        {data.tentative.length > 0 && ( // 有暂定倾向时展示样本不足主题。
          <section aria-labelledby="tentative-heading">
            <h2
              id="tentative-heading"
              className="text-base font-semibold text-neutral-900"
            >
              Needs more practice to confirm
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              These topics have fewer than {data.parameters.minAnswers} answers, so the result is
              only a first impression.
            </p>
            <ul className="mt-4 grid gap-3 md:grid-cols-2">
              {data.tentative.map((row) => ( // 遍历暂定主题并生成卡片。
                <TopicCard key={row.topic} row={row} practisingKey={practisingKey} onPractice={onPractice} />
              ))}
            </ul>
          </section>
        )}

        {/* ---------- not practised ---------- */}
        {data.notPractised.length > 0 && ( // 有未练习主题时显示起步练习列表。
          <section aria-labelledby="new-heading">
            <h2
              id="new-heading"
              className="text-base font-semibold text-neutral-900"
            >
              Not practised yet
            </h2>
            <ul className="mt-4 space-y-2">
              {data.notPractised.map((row) => ( // map每个未练主题。
                <li
                  key={row.topicId}
                  className={`${cardClass} flex items-center justify-between gap-3 !py-3`}
                >
                  <span className="min-w-0 truncate text-sm text-neutral-800">
                    {row.topic}
                  </span>
                  <PracticeButton
                    topicId={row.topicId}
                    label="Start practising"
                    practisingKey={practisingKey}
                    onPractice={onPractice}
                  />{/* 将主题ID、按钮状态和练习处理器传给按钮。 */}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ---------- mastered ---------- */}
        {data.mastered.length > 0 && ( // 有已掌握主题时提供可折叠列表。
          <details className={cardClass}>
            <summary className="cursor-pointer text-sm font-semibold text-neutral-900">
              Mastered topics ({data.mastered.length})
            </summary>
            <ul className="mt-3 space-y-2">
              {data.mastered.map((row) => ( // 遍历已掌握主题。
                <li
                  key={row.topic}
                  className="flex items-center justify-between gap-3 text-sm text-neutral-700"
                >
                  <span className="min-w-0 truncate">{row.topic}</span>
                  <span className="shrink-0 text-xs text-neutral-500">
                    {row.mastery.toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}

        {/* ---------- trend ---------- */}
        {data.totals.answered > 0 && ( // 有答题时展示分数趋势。
          <section aria-labelledby="trend-heading">
            <h2
              id="trend-heading"
              className="text-base font-semibold text-neutral-900"
            >
              Quiz scores over time
            </h2>
            <div className={`${cardClass} mt-4`}>
              {data.history.length >= 2 ? ( // 至少两次测验才画趋势图，否则提示需继续作答。
                <TrendChart points={data.history} />
              ) : (
                <p className="py-6 text-center text-sm text-neutral-500">
                  Complete at least 2 quizzes to see how your scores change.
                </p>
              )}
            </div>
          </section>
        )}

        {/* ---------- how it works ---------- */}
        <details className={cardClass}>
          <summary className="cursor-pointer text-sm font-semibold text-neutral-900">
            How is mastery calculated?
          </summary>
          <div className="mt-3 space-y-2 text-sm leading-relaxed text-neutral-600">
            <p>{/* 第一段解释近期正确率和整体正确率的加权公式。 */}
              For each topic, mastery = {data.parameters.recentWeight} × recent accuracy +{" "}
              {Math.round((1 - data.parameters.recentWeight) * 100) / 100} × overall accuracy. Recent
              accuracy looks at your last {data.parameters.recentWindow} answers on that topic.
            </p>
            <p>{/* 第二段解释弱项、学习中、掌握和最少样本阈值。 */}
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
  );
}
