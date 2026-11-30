import Spinner from "@/app/components/Spinner"; // 导入通用加载动画组件。
import type { HistoryPoint, Status, Tendency, TopicRow } from "./types"; // 仅导入本地数据类型。

const STATUS_STYLE: Record<Status, { label: string; badge: string }> = { // 每个Status键对应界面标签和Tailwind徽章类。
  weak: {
    label: "Weak",
    badge: "bg-coral-100 text-coral-800  ",
  },
  learning: {
    label: "Learning",
    badge: "bg-amber-100 text-amber-900  ",
  },
  mastered: {
    label: "Mastered",
    badge: "bg-sage-100 text-sage-800  ",
  },
  insufficient_data: {
    label: "Not enough data",
    badge: "bg-neutral-100 text-neutral-600  ",
  },
};

const BAR_COLOR: Record<Tendency, string> = { // 把掌握倾向映射为进度条颜色类。
  weak: "bg-coral-600",
  learning: "bg-amber-500",
  mastered: "bg-sage-600",
};

const primaryButton = // 多个练习按钮共享的基础样式字符串。
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-coral-600 px-5 text-sm font-semibold text-white transition hover:bg-coral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50  ";

export const cardClass = // 导出主题卡片共用样式。
  "rounded-2xl border border-neutral-200 bg-white p-6  ";

export function StatusBadge({ status }: { status: Status }) { // 展示掌握状态；props含status字段。
  return ( // 返回徽章元素。
    <span
      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status].badge}`}
    >{/* className拼接固定布局类和当前状态对应的badge颜色类。 */}
      {STATUS_STYLE[status].label}{/* 用status索引字典，显示状态标签。 */}
    </span>
  );
}

export function MasteryBar({ // 进度条组件；从props解构各项设置。
  value,
  tendency,
  faded,
  label,
}: { // 冒号后声明props对象类型。
  value: number;
  tendency: Tendency;
  faded?: boolean;
  label: string;
}) {
  const width = value > 0 ? Math.max(value * 100, 2) : 0; // 正分数换算百分宽度且至少2%；0则宽度为0。

  return ( // 返回符合meter语义的进度条。
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={value}
      className="h-2 overflow-hidden rounded-full bg-neutral-200"
    >{/* role和aria数值属性让辅助技术读取进度；class类设置灰色圆角轨道。 */}
      <div
        className={`h-full rounded-full ${BAR_COLOR[tendency]} ${faded ? "opacity-40" : ""}`}
        style={{ width: `${width}%` }}
      />{/* 内层条宽由style百分比控制；背景色按tendency映射；faded时降低透明度。 */}
    </div>
  );
}

export type PracticeProps = { // 练习按钮共享的props类型。
  practisingKey: string | null;
  onPractice: (topicId: string) => void;
};

export function PracticeButton({ // 出题按钮组件；解构目标和处理函数。
  topicId,
  label,
  practisingKey,
  onPractice,
}: PracticeProps & { topicId: string; label: string }) { // &合并通用props与主题ID、按钮文案。
  const isThis = practisingKey === topicId; // 判断当前按钮是否正在生成测验。

  return ( // 返回可点击的button。
    <button
      type="button"
      onClick={() => onPractice(topicId)}
      disabled={practisingKey !== null}
      className={primaryButton}
    >{/* type=button避免提交表单；onClick传topicId；disabled在任一生成任务期间锁定。 */}
      {isThis && <Spinner className="h-3.5 w-3.5" />}{/* &&条件渲染当前按钮的加载图标。 */}
      {isThis ? "Generating..." : label}{/* 三元表达式显示生成中或传入按钮文字。 */}
    </button>
  );
}

export function TopicCard({ row, practisingKey, onPractice }: PracticeProps & { row: TopicRow }) { // 主题卡片；props类型由通用练习属性和row合并。
  return ( // 返回列表项卡片。
    <li className={cardClass}>{/* li表示列表条目；cardClass提供共享卡片样式。 */}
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
      <StatusBadge status={row.status} />{/* 传入当前主题的正式状态。 */}
      </div>

      <div className="mt-3">
        <MasteryBar
          value={row.mastery}
          tendency={row.tendency}
          faded={row.status === "insufficient_data"}
          label={`Mastery of ${row.topic}`}
        />{/* value为掌握分；tendency选择颜色；数据不足时淡化；label提供无障碍名称。 */}
      </div>

      <p className="mt-3 text-xs leading-relaxed text-neutral-600">
        {row.explanation}
      </p>

      <div className="mt-3">
        {row.topicId ? ( // 有当前数据库topicId时允许按该主题练习。
          <PracticeButton
            topicId={row.topicId}
            label="Practice this topic"
            practisingKey={practisingKey}
            onPractice={onPractice}
          />/* 将主题ID、按钮文字及当前练习状态传给按钮。 */
        ) : (
          <p className="text-xs text-neutral-500">
            This topic no longer exists because the document was processed again.
          </p>
        )}
      </div>
    </li>
  );
}

function formatDate(iso: string) { // 将ISO日期格式化成用户本地日期。
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }); // undefined使用浏览器地区；配置显示短月份和日号。
}

export function TrendChart({ points }: { points: HistoryPoint[] }) { // 根据测验历史绘制SVG折线图。
  const W = 600;
  const H = 180;
  const left = 38;
  const right = 12;
  const top = 12;
  const bottom = 26;

  const x = (i: number) => // 将索引换算为图表横坐标。
    left + (i * (W - left - right)) / Math.max(points.length - 1, 1);
  const y = (percent: number) => top + (1 - percent / 100) * (H - top - bottom); // 将百分数映射到垂直坐标；高分靠上。

  const path = points // 生成SVG折线路径字符串。
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(p.scorePercent).toFixed(1)}`)
    .join(" ");

  const first = points[0]; // 最早一次测验。
  const last = points[points.length - 1]; // 最近一次测验。

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Quiz score over your last ${points.length} quizzes, from ${first.scorePercent}% to ${last.scorePercent}%`}
      className="h-auto w-full"
    >{/* SVG坐标范围为W×H；role和aria-label说明图表含义；className使图表响应式缩放。 */}
      {[0, 50, 100].map((value) => ( // map绘制0%、50%、100%三条网格线。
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
        className="stroke-coral-600"
      />{/* d是上方计算的路径；fill关闭填充；strokeWidth和strokeLinejoin设置线条。 */}

      {points.map((p, i) => ( // 每个历史分数绘制一个圆点。
        <circle
          key={p.attemptId}
          cx={x(i)}
          cy={y(p.scorePercent)}
          r={3.5}
          className="fill-coral-600"
        >{/* key用attemptId保持稳定；cx/cy为坐标；r为半径；className设置点颜色。 */}
          <title>{`${formatDate(p.completedAt)}: ${p.scorePercent}% (${p.correct}/${p.total})`}</title>{/* title为悬停提示，模板字符串插入日期、分数和答题数。 */}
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
