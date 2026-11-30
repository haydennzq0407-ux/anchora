"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react"; // 导入副作用、DOM引用和状态Hook。
import Link from "next/link"; // 导入站内链接组件。
import { useRouter } from "next/navigation"; // 导入客户端路由控制器Hook。
import Spinner from "@/app/components/Spinner"; // 导入加载图标。
import DocumentPicker from "../DocumentPicker"; // 导入文档选择器。
import { useProcessedDocuments } from "../useProcessedDocuments"; // 导入文档加载和选择状态。
import MasteryReport from "./MasteryReport"; // 导入统计报告组件。
import type { MasteryData } from "./types"; // 仅导入进度数据类型。

// How many questions a "Practice this topic" quiz has
const PRACTICE_QUESTION_COUNT = 5; // 每次按主题练习生成5道题。

export default function ProgressView() { // 默认导出进度页面客户端组件。
  const { documents, error: documentsError, selectedId, setSelectedId } = useProcessedDocuments(); // 解构文档Hook结果；error重命名为documentsError。

  const [data, setData] = useState<MasteryData | null>(null); // 掌握度API数据状态。
  const [dataError, setDataError] = useState(""); // API错误文字。
  const [reloadKey, setReloadKey] = useState(0); // 递增此键会重新触发读取effect。

  const [practisingKey, setPractisingKey] = useState<string | null>(null); // 正在生成测验的主题ID，可空。
  const [practiceError, setPracticeError] = useState(""); // 练习出题错误消息。

  const router = useRouter(); // 取得push等客户端导航方法。

  // Identifies the current practice request. It is bumped when the page is hidden, so a
  // request that finishes later does not navigate away from whatever page the user is on.
  const runRef = useRef(0); // 保存当前请求编号；更新它不会触发重渲染。

  // With cacheComponents, Next.js keeps this page mounted but hidden (React Activity) while the
  // user is on another route. Reset the temporary state when the page is hidden; the data
  // itself is refreshed by the effects below when the page is shown again.
  useLayoutEffect(() => { // 页面被隐藏/卸载时同步清理临时状态。
    return () => { // 清理函数在布局阶段执行。
      runRef.current += 1; // 使进行中的异步请求编号失效。
      setPractisingKey(null); // 清除加载状态。
      setPracticeError(""); // 清除错误提示。
    };
  }, []);

  // Load the mastery data of the selected document. The old data stays on screen while it
  // refreshes, so coming back from a quiz does not flash a loading skeleton.
  useEffect(() => { // 所选文档或reloadKey变化时获取掌握度。
    if (!selectedId) return; // 未选文档则跳过请求。

    let cancelled = false; // 避免旧请求响应覆盖新页面状态。

    async function loadMastery() { // 定义异步读取进度函数。
      try { // 请求并解析数据。
        setDataError(""); // 清除之前错误。

        const response = await fetch(`/api/mastery?documentId=${selectedId}`); // 请求当前文档掌握度接口。
        const result = await response.json().catch(() => null); // 解析JSON；失败回退null。

        if (cancelled) return; // 已取消时丢弃过期响应。

        if (!response.ok || !result?.success) { // HTTP或业务状态失败时设置错误消息。
          setDataError(result?.error || "Failed to load your progress.");
          return;
        }

        setData(result); // 保存掌握度数据。
      } catch (error) { // 捕获网络错误。
        console.error(error);
        if (!cancelled) setDataError("Failed to load your progress."); // 请求仍有效时显示通用错误。
      }
    }

    loadMastery(); // 启动异步读取。

    return () => { // effect清理函数。
      cancelled = true; // 标记请求响应无需处理。
    };
  }, [selectedId, reloadKey]);

  async function handlePractice(topicId: string) { // 点击主题练习按钮时生成主题测验。
    if (!selectedId || practisingKey) return; // 无文档或已有生成任务时提前退出。

    const run = ++runRef.current; // 增加请求编号并保存本次编号。
    let navigating = false; // 标记是否已开始路由跳转。

    try { // 请求后端生成测验。
      setPractisingKey(topicId); // 显示该主题加载状态。
      setPracticeError(""); // 清除旧错误。

      const response = await fetch("/api/quiz/generate", { // 调用测验生成API。
        method: "POST", // POST提交生成请求。
        headers: { "Content-Type": "application/json" }, // 声明请求体为JSON。
        body: JSON.stringify({ // 序列化文档、主题和题数参数。
          documentId: selectedId,
          topicId,
          count: PRACTICE_QUESTION_COUNT,
        }),
      });

      const result = await response.json().catch(() => null); // 解析JSON；无效响应时回退null。

      // The user left this page while the quiz was being generated
      if (run !== runRef.current) return; // 用户已离开或启动新请求时丢弃旧结果。

      if (!response.ok || !result?.quiz?.id) { // 生成失败或未返回测验ID时显示错误。
        setPracticeError(result?.error || "Failed to generate the quiz.");
        return;
      }

      // Stay in the "generating" state while the next page loads
      navigating = true; // finally中保留生成状态，等待新页面加载。
      router.push(`/dashboard/quiz/${result.quiz.id}`); // 跳转到新测验页面。
    } catch (error) { // 捕获请求异常。
      console.error(error);
      if (run === runRef.current) setPracticeError("Failed to generate the quiz.");
    } finally { // 无论成功失败都会运行收尾。
      if (!navigating && run === runRef.current) {
        setPractisingKey(null);
      }
    }
  }

  // ---------- render ----------

  const ready = data !== null && data.documentId === selectedId; // 确保当前数据属于选中文档。
  const selectedTitle = documents?.find((d) => d.id === selectedId)?.title; // 安全地查找文档标题。
  const practisingName = // 从已练和未练列表中查找正在生成的主题名称。
    data?.topics.find((t) => t.topicId === practisingKey)?.topic ??
    data?.notPractised.find((t) => t.topicId === practisingKey)?.topic;

  return ( // 渲染标题、提示状态和报告内容。
    <div>{/* 页面根容器。 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight text-neutral-900">
            Progress
          </h1>
          <p className="mt-1.5 text-sm text-neutral-600">
            See which topics you have mastered and which need more practice.
          </p>
        </div>

      {documents && documents.length > 1 && ( // 多份文档时显示文档选择器。
          <DocumentPicker
            ariaLabel="Choose a document for progress"
            options={documents}
            value={selectedId ?? ""}
            onChange={setSelectedId}
          />
        )}
      </div>

      {documents && documents.length === 1 && selectedTitle && ( // 只有一个文档时直接显示标题。
        <p className="mt-3 text-sm text-neutral-600">{selectedTitle}</p>
      )}

      {documentsError && ( // 文档列表加载错误提示。
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {documentsError}
        </p>
      )}

      {practiceError && ( // 练习测验生成错误提示。
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {practiceError}
        </p>
      )}

      {practisingKey && ( // 正在生成时显示状态卡片和Spinner。
        <p
          role="status"
          className="mt-6 flex items-center gap-2 rounded-lg border border-coral-200 bg-coral-50 px-3 py-2 text-sm text-coral-800"
        >
          <Spinner className="h-4 w-4" />{/* 加载图标组件；className设宽高。 */}
          Generating a {PRACTICE_QUESTION_COUNT}-question quiz{practisingName ? ` on ${practisingName}` : ""}.
          This can take a minute or more, please keep this page open.
        </p>
      )}

      {documents === null && !documentsError && ( // 文档仍加载且无错误时显示骨架屏。
        <div className="mt-8 space-y-3 animate-pulse" aria-busy="true" aria-label="Loading">
          <div className="h-24 rounded-2xl bg-neutral-200" />
          <div className="h-48 rounded-2xl bg-neutral-200" />
        </div>
      )}

      {documents && documents.length === 0 && ( // 无文档时显示上传引导。
        <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center">
          <p className="text-sm font-medium text-neutral-900">
            No processed documents yet
          </p>
          <p className="mt-1 text-sm text-neutral-500">
            Upload a document and take a quiz to see your progress here.
          </p>
          <Link
            href="/dashboard/chat"
            className="mt-5 inline-flex h-11 items-center rounded-xl bg-coral-600 px-5 text-sm font-semibold text-white transition hover:bg-coral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 focus-visible:ring-offset-2"
          >
            Go to Chat to upload
          </Link>
        </div>
      )}

      {selectedId && dataError && ( // 有选中文档且数据请求失败时显示重试面板。
        <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center">
          <p role="alert" className="text-sm font-medium text-red-700">
            {dataError}
          </p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-4 inline-flex h-9 items-center rounded-lg border border-red-200 px-4 text-sm font-medium text-red-700 transition hover:bg-red-100"
          >{/* 点击时递增reloadKey，触发useEffect重新请求。 */}
            Try again
          </button>
        </div>
      )}

      {selectedId && !ready && !dataError && ( // 选中文档但数据还没准备好时显示加载骨架。
        <div className="mt-8 space-y-3 animate-pulse" aria-busy="true" aria-label="Loading progress">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-2xl bg-neutral-200" />
            ))}
          </div>
          <div className="h-56 rounded-2xl bg-neutral-200" />
        </div>
      )}

      {ready && data && ( // 数据属于当前文档且ready时渲染报告。
        <MasteryReport data={data} practisingKey={practisingKey} onPractice={handlePractice} />/* 传入统计数据、加载主题和练习回调。 */
      )}
    </div>
  );
}
