"use client";

import { useEffect, useRef, useState } from "react"; // 导入React副作用、引用和状态Hook。
import Link from "next/link"; // 导入站内导航组件。
import { useSearchParams } from "next/navigation"; // 导入读取当前URL查询参数的Hook。
import Spinner from "@/app/components/Spinner"; // 导入加载动画。

import QuestionCard from "./QuestionCard"; // 导入单题卡片组件。
import type { Letter, LoadedQuiz, ReportStatus, SubmitResult } from "./types"; // 仅导入答案字母、测验、报告状态和提交结果类型。

const primaryButton = // 主按钮共用Tailwind类名。
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-coral-600 px-6 text-[15px] font-semibold text-white transition hover:bg-coral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50  ";

const secondaryButton = // 次要按钮共用Tailwind类名。
  "inline-flex h-12 items-center justify-center rounded-xl border border-neutral-300 bg-white px-6 text-[15px] font-semibold text-neutral-700 transition hover:bg-neutral-50   ";

export default function QuizRunner({ quizId }: { quizId: string }) { // 测验页面主客户端组件；props包含字符串quizId。
  const [quiz, setQuiz] = useState<LoadedQuiz | null>(null); // 测验数据状态；未加载时null。
  const [loading, setLoading] = useState(true); // 加载状态初始true。
  const [loadError, setLoadError] = useState(""); // 测验加载错误消息。

  const [answers, setAnswers] = useState<Record<string, Letter>>({}); // 题目ID到所选字母的对象映射。
  const [submitting, setSubmitting] = useState(false); // 提交中的状态。
  const [submitError, setSubmitError] = useState(""); // 提交失败提示。
  const [result, setResult] = useState<SubmitResult | null>(null); // 判分结果；未提交时null。

  const [reportingId, setReportingId] = useState<string | null>(null); // 当前打开报告选项的题目ID。
  const [reportStatus, setReportStatus] = useState<Record<string, ReportStatus>>({}); // 题目ID到报告发送状态的映射。

  // 开始作答的时间，提交时一起发给服务器，用来统计作答时长。
  // 在 effect 里设置而不是渲染时设置，避免渲染阶段读取当前时间。
  const startedAtRef = useRef<string | null>(null); // 保存开始时间，不因修改触发重渲染。

  // Where the student came from decides where "Done" and the back links lead
  const fromChat = useSearchParams()?.get("from") === "chat"; // URL参数from为chat时表示从聊天页进入。
  const backHref = fromChat ? "/dashboard/chat" : "/dashboard/documents"; // 三元表达式选择返回路由。
  const backLabel = fromChat ? "Back to chat" : "Back to documents"; // 同样选择返回链接文字。

  useEffect(() => { // quizId变化时读取测验详情。
    let cancelled = false; // 防止页面卸载后处理旧请求结果。

    async function loadQuiz() { // 定义异步加载函数。
      try { // 请求并解析API响应。
        const response = await fetch(`/api/quiz/${quizId}`); // GET目标测验接口。
        const data = await response.json().catch(() => null); // JSON解析失败时回退null。

        if (cancelled) return; // 清理后不再更新页面状态。

        if (!response.ok || !data?.quiz) { // HTTP失败或无quiz数据时显示错误。
          setLoadError(data?.error || "Unable to load this quiz.");
          return;
        }

        setQuiz(data.quiz); // 保存测验数据。
        // Keep the original start time if this page is hidden and shown again
        startedAtRef.current ??= new Date().toISOString(); // 仅在引用为空时设置当前ISO时间。
      } catch (error) { // 捕获网络异常。
        console.error(error);
        if (!cancelled) setLoadError("Unable to load this quiz.");
      } finally { // 请求结束时运行。
        if (!cancelled) setLoading(false); // 若页面仍有效则隐藏加载状态。
      }
    }

    loadQuiz(); // 启动请求。

    return () => { // effect清理函数。
      cancelled = true; // 标记旧响应无效。
    };
  }, [quizId]);

  function selectAnswer(questionId: string, letter: Letter) { // 记录某题选择的答案字母。
    if (result || submitting) return; // 已判分或正提交时锁定选项。
    setAnswers((current) => ({ ...current, [questionId]: letter })); // 函数式更新；展开旧映射并用动态键保存新字母。
  }

  async function handleSubmit() { // 提交全部答案并取得判分结果。
    if (!quiz || submitting || result) return; // 未加载、正在提交或已有结果时不重复处理。

    setSubmitting(true); // 禁用按钮并显示提交状态。
    setSubmitError(""); // 清除旧错误。

    try {
      const response = await fetch("/api/quiz/submit", { // 向提交接口发送请求。
        method: "POST", // 使用POST。
        headers: { "Content-Type": "application/json" }, // 请求正文为JSON。
        body: JSON.stringify({ // 序列化测验ID、开始时间和答案数组。
          quizId: quiz.id,
          startedAt: startedAtRef.current ?? undefined,
          answers: quiz.questions.map((q) => ({ // map确保每道题都带题目ID和当前选择。
            questionId: q.id,
            answer: answers[q.id],
          })),
        }),
      });

      const data = await response.json().catch(() => null); // 解析服务端JSON响应。

      if (!response.ok || !data?.results) { // HTTP错误或缺少判分结果时显示错误。
        setSubmitError(data?.error || "Failed to submit your answers.");
        return;
      }

      setResult(data); // 保存判分结果，页面切换到复盘模式。
      window.scrollTo({ top: 0, behavior: "smooth" }); // 平滑滚到页面顶部。
    } catch (error) { // 捕获提交请求异常。
      console.error(error);
      setSubmitError("Failed to submit your answers.");
    } finally { // 成功或失败后都会执行。
      setSubmitting(false); // 恢复提交按钮状态。
    }
  }

  function handleTryAgain() { // 重置测验状态以再次作答。
    setAnswers({}); // 清空已选答案。
    setResult(null);
    setSubmitError("");
    setReportingId(null);
    startedAtRef.current = new Date().toISOString(); // 更新新一轮开始时间。
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleReport(questionId: string, reason: string) { // 向服务端提交题目问题报告。
    setReportingId(null);
    setReportStatus((current) => ({ ...current, [questionId]: "sending" })); // 更新指定题目的状态为发送中。

    try {
      const response = await fetch("/api/quiz/report", { // 请求题目报告API。
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, reason }),
      });

      setReportStatus((current) => ({ // 复制旧状态并写入当前题目的结果。
        ...current,
        [questionId]: response.ok ? "sent" : "error", // HTTP成功标记已送达，否则错误。
      }));
    } catch (error) { // 捕获网络异常并标记失败。
      console.error(error);
      setReportStatus((current) => ({ ...current, [questionId]: "error" }));
    }
  }

  // ---------- loading / error states ----------

  if (loading) { // 加载中时提前返回骨架屏。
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

  if (loadError || !quiz) { // 有加载错误或缺少测验时提前返回错误面板。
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

  if (quiz.questions.length === 0) { // 空测验时显示无题提示。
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

  const total = quiz.questions.length; // 题目总数。
  const answeredCount = quiz.questions.filter((q) => answers[q.id]).length; // 过滤已有答案的题并计数。
  const allAnswered = answeredCount === total; // 判断是否每题都已回答。
  const resultById = new Map((result?.results ?? []).map((r) => [r.questionId, r])); // 把判分行按题目ID建Map便于查询。

  return ( // 返回答题或结果复盘界面。
    <div className="mx-auto max-w-3xl">{/* 页面根容器。 */}
      <Link
        href={backHref}
        className="inline-flex min-h-11 items-center rounded-lg border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600"
      >
        &larr; {backLabel}
      </Link>

      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-neutral-900">
        {quiz.title}
      </h1>
      <p className="mt-1.5 text-sm text-neutral-500">
        {total} {total === 1 ? "question" : "questions"} generated by AI from your document.
      </p>

      {typeof quiz.requested_count === "number" && total < quiz.requested_count && ( // 请求题数有效且生成题目少于请求数时显示提示。
        <p
          role="status"
          className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          You asked for {quiz.requested_count} questions, but only {total} could be generated
          this time (the AI service was slow or unavailable). You can still take this quiz, or
          generate a new one from the documents page.
        </p>
      )}

      {result ? ( // 有result时显示成绩，否则显示作答进度。
        <section
          aria-label="Quiz result"
          className="mt-6 rounded-2xl border border-coral-200 bg-coral-50 p-7"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-neutral-500">Your score</p>
              <p className="mt-1 font-display text-5xl font-semibold tracking-tight text-neutral-900">
                {result.correctAnswers} / {result.totalQuestions}
                <span className="ml-3 text-lg font-medium text-neutral-500">
                  {result.scorePercent}%
                </span>
              </p>
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={handleTryAgain} className={primaryButton}>{/* type=button；点击重置；className复用主按钮样式。 */}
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
            className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-200"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={answeredCount}
            aria-label="Questions answered"
          >
            <div
              className="h-full rounded-full bg-coral-600 transition-all"
              style={{ width: `${(answeredCount / total) * 100}%` }}
            />
          </div>
        </div>
      )}

      <ol className="mt-6 space-y-4">{/* ol为有序题目列表；mt-6上边距；space-y-4题间距。 */}
        {quiz.questions.map((question, index) => ( // map逐题渲染QuestionCard；index用于题号。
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

      {!result && ( // 判分前显示提交区域。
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
            >{/* disabled要求全答完且未提交中；onClick绑定handleSubmit。 */}
              {submitting && <Spinner className="h-4 w-4" />}{/* 提交中显示加载图标。 */}
              {submitting ? "Submitting..." : "Submit answers"}{/* 按提交状态切换按钮文字。 */}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
