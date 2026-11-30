import { LETTERS, type Letter, type QuizQuestion, type ReportStatus, type ResultItem } from "./types"; // 导入选项字母常量及题目、状态类型。

const REPORT_OPTIONS = [ // 用户可选择的题目问题报告原因。
  { value: "wrong_answer", label: "The answer is wrong" },
  { value: "unclear", label: "The question is unclear" },
  { value: "off_topic", label: "Not from my material" },
  { value: "other", label: "Other problem" },
] as const; // as const保留每个value/label为字面量类型。

type QuestionCardProps = { // 题目卡片接收的所有属性类型。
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

export default function QuestionCard({ // 默认导出题目卡片组件；解构props字段。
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
}: QuestionCardProps) { // 结束解构并标注props类型。
  return ( // 返回单题、选项和判分说明。
    <li
      key={question.id}
      className="rounded-2xl border border-neutral-200 bg-white p-7"
    >{/* li表示题目列表项；key唯一标识；className设置边框、圆角、底色和内距。 */}
      <div className="flex items-start justify-between gap-3">{/* flex横向分布题号和标签；items-start顶部对齐；gap-3留间距。 */}
        <p className="text-xs font-medium text-neutral-500">
          Question {index + 1}
        </p>
        <div className="flex items-center gap-2">
          {graded && ( // 已判分时显示正确/错误徽章。
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                graded.isCorrect
                  ? "bg-sage-100 text-sage-800  "
                  : "bg-red-50 text-red-700  "
              }`}
            >
              {graded.isCorrect ? "Correct" : "Incorrect"}
            </span>
          )}
          {question.topic_name && ( // 主题名称非空时显示主题标签。
            <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-600">
              {question.topic_name}
            </span>
          )}
        </div>
      </div>

      <h2 className="mt-3 font-display text-xl font-semibold leading-snug text-neutral-900">
        {question.question}
      </h2>

      <div
        role="radiogroup"
        aria-label={`Answer options for question ${index + 1}`}
        className="mt-5 space-y-3"
      >{/* role=radiogroup表示一组选项；aria-label包含题号；className控制选项间距。 */}
        {LETTERS.map((letter) => { // 逐个选项字母生成按钮。
          const isSelected = selected === letter; // 当前选项是否被用户选择。
          const isCorrectOption = graded?.correctAnswer === letter; // 安全比较判分后的正确字母。
          const isWrongPick = graded && graded.selectedAnswer === letter && !graded.isCorrect; // 判断此项是否为用户选错的选项。

          let style = // 默认选项外观；let允许后面按状态覆盖。
            "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50   ";

          if (graded) { // 判分后依据正误选择样式。
            style = isCorrectOption
              ? "border-sage-300 bg-sage-50  "
              : isWrongPick
                ? "border-red-300 bg-red-50  "
                : "border-neutral-200 opacity-70 ";
          } else if (isSelected) { // 未判分但已选择时使用强调样式。
            style =
              "border-2 border-coral-600 bg-coral-50  ";
          }

          return ( // 返回一个可选按钮。
            <button
              key={letter}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={Boolean(graded) || submitting}
              onClick={() => onSelect(question.id, letter)}
              className={`flex min-h-14 w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-[15px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 focus-visible:ring-offset-2 disabled:cursor-default ${style}`}
            >{/* key为选项字母；role=radio；aria-checked提供选择状态；disabled锁定判分后/提交中。 */}
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-current text-xs font-semibold text-neutral-500">{/* 圆形字母标记；flex居中；h/w尺寸；rounded-full圆形。 */}
                {letter}
              </span>
              <span className="text-neutral-800">{/* 选项正文文字颜色。 */}
                {question.options[letter]}
              </span>
            </button>
          );
        })}
      </div>

      {graded && ( // 只有提交判分后显示解释、证据和报告控件。
        <div className="mt-4 space-y-3 border-t border-neutral-200 pt-4">
          <p className="text-sm text-neutral-700">
            <span className="font-semibold text-neutral-900">
              Correct answer: {graded.correctAnswer}.{" "}
            </span>
            {graded.explanation}
          </p>

          <blockquote className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm leading-relaxed text-neutral-600">{/* blockquote语义引用块；类设置浅底、内距、字号和行距。 */}
            <span className="font-medium text-neutral-500">
              Source{graded.sourcePageNumber ? `, page ${graded.sourcePageNumber}` : ""}:
            </span>{" "}
            {graded.evidenceQuote}
          </blockquote>

          <div className="text-xs">
            {reportState === "sent" ? ( // 已发送时显示成功文字。
              <span className="text-sage-700">
                Thanks, your report was saved.
              </span>
            ) : reporting ? ( // 报告选择菜单打开时显示原因按钮。
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-neutral-500">What is wrong?</span>
                {REPORT_OPTIONS.map((option) => ( // map逐个原因创建选择按钮。
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onReport(question.id, option.value)}
                    className="min-h-9 rounded-lg border border-neutral-300 px-3 py-1 font-medium text-neutral-700 transition hover:bg-neutral-50"
                  >{/* 点击将questionId和原因value传给onReport；className设置轻量按钮样式。 */}
                    {option.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onCancelReport}
                  className="px-1 text-neutral-500 hover:text-neutral-900"
                >{/* 点击调用取消回调，关闭报告原因列表。 */}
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
                >{/* 点击进入报告模式；sending时禁用；文字按报告状态变化。 */}
                  {reportState === "sending" ? "Sending..." : "Report a problem with this question"}
                </button>
                {reportState === "error" && ( // 发送失败时显示alert错误文字。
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
