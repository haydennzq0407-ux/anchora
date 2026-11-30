"use client";

import { useEffect, useState } from "react"; // 导入React副作用Hook和状态Hook。
import Link from "next/link"; // 导入站内链接组件。
import DocumentPicker from "./DocumentPicker"; // 导入文档选择器。
import { useProcessedDocuments } from "./useProcessedDocuments"; // 导入管理文档列表的自定义Hook。

type TopicPreview = { topic: string; mastery?: number; status?: string; answered?: number }; // 概览主题字段；?表示后三项可选。

type OverviewData = { // API概览响应的数据结构。
  documentId: string;
  totals: { answered: number; accuracy: number | null };
  review: TopicPreview[];
  tentative: TopicPreview[];
  mastered: TopicPreview[];
  notPractised: TopicPreview[];
};

const statusLabel: Record<string, string> = { // 把后端状态码映射为界面文字。
  weak: "Review",
  learning: "Learning",
  insufficient_data: "Early result",
  mastered: "Mastered",
};

// 状态标签与进度条颜色：weak=珊瑚红，learning=琥珀，mastered=鼠尾草绿，其余=灰。
function statusStyle(status?: string) {
  if (status === "weak") return "bg-coral-100 text-coral-800";
  if (status === "learning") return "bg-amber-100 text-amber-900";
  if (status === "mastered") return "bg-sage-100 text-sage-800";
  return "bg-neutral-100 text-neutral-600";
}

function barColor(status?: string) {
  if (status === "weak") return "bg-coral-600";
  if (status === "learning") return "bg-amber-500";
  return "bg-sage-600";
}

export default function StudyOverview() { // 默认导出客户端学习概览组件。
  const { documents: loadedDocuments, error: documentsError, selectedId, setSelectedId } = useProcessedDocuments(); // 调用Hook并解构状态；冒号将documents/error重命名。
  const [loadedData, setData] = useState<OverviewData | null>(null); // 保存API数据，初始null。
  const [dataLoading, setDataLoading] = useState(false); // 掌握数据加载状态。
  const [progressError, setProgressError] = useState(""); // 进度请求错误文字。

  const documents = loadedDocuments ?? []; // 文档未加载时临时用空数组渲染。
  const documentsLoading = loadedDocuments === null && !documentsError; // 文档为null且无错误代表正在加载。
  const error = documentsError || progressError; // 合并文档错误和进度错误。
  // Only show progress that belongs to the selected document
  const data = loadedData?.documentId === selectedId ? loadedData : null; // 只展示属于当前选中文档的数据。

  useEffect(() => { // 选中文档变化时读取其掌握度数据。
    if (!selectedId) return; // 未选文档则不请求。

    let cancelled = false; // 卸载或切换文档时防止过期响应改状态。

    async function loadProgress() { // 定义异步加载函数。
      setDataLoading(true); // 显示加载状态。
      setProgressError(""); // 清除上一次错误。

      try {
        const response = await fetch(`/api/mastery?documentId=${selectedId}`); // 请求所选文档的掌握度API。
        const result = await response.json().catch(() => null); // 解析JSON；无效响应体回退null。

        if (!response.ok || !result?.success) { // HTTP不成功或应用标记失败时抛错。
          throw new Error(result?.error || "Unable to load your study progress.");
        }

        if (!cancelled) setData(result as OverviewData); // 仍有效时保存结果；as断言响应类型。
      } catch (loadError) { // 捕获请求或解析错误。
        if (!cancelled) {
          setProgressError(loadError instanceof Error ? loadError.message : "Unable to load your study progress.");
        }
      } finally { // 成功或失败都会执行。
        if (!cancelled) setDataLoading(false); // 结束加载状态。
      }
    }

    loadProgress(); // 启动请求。
    return () => { // effect清理函数。
      cancelled = true; // 标记旧请求结果无效。
    };
  }, [selectedId]);

  const selectedTitle = documents.find((document) => document.id === selectedId)?.title; // 查当前选中文档标题；?.处理没找到。
  const topicGroup = data?.review.length // 按优先级选择要预览的主题分组。
    ? { title: "Focus topics", topics: data.review.slice(0, 3) }
    : data?.tentative.length
      ? { title: "Topics to practise more", topics: data.tentative.slice(0, 3) }
      : data?.notPractised.length
        ? { title: "Topics not practised yet", topics: data.notPractised.slice(0, 3) }
        : data?.mastered.length
          ? { title: "Recently mastered topics", topics: data.mastered.slice(0, 3) }
          : null;

  return ( // 按加载、错误、空数据或成功状态渲染内容。
    <section className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6" aria-labelledby="study-overview-title">{/* section=语义分区；类设置间距卡片；aria-labelledby关联标题ID。 */}
      <div className="flex flex-wrap items-start justify-between gap-3">{/* flex换行布局；items-start顶端对齐；justify-between两侧分布；gap留空。 */}
        <div>
          <h2 id="study-overview-title" className="font-display text-xl font-semibold text-neutral-900">
            Study overview
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            A quick look at your recent answers and topics to focus on.
          </p>
        </div>
        {documents.length > 1 && ( // 多于一个文档时才显示选择器。
          <DocumentPicker
            ariaLabel="Choose a document for the study overview"
            options={documents}
            value={selectedId ?? ""}
            onChange={setSelectedId}
          />
        )}
      </div>

      {documentsLoading || dataLoading ? ( // 任一请求加载中时显示骨架屏。
        <div className="mt-5 grid gap-3 sm:grid-cols-4" aria-busy="true" aria-label="Loading study progress">
          {[0, 1, 2, 3].map((item) => <div key={item} className="h-20 animate-pulse rounded-xl bg-neutral-100" />)}
        </div>
      ) : error ? ( // 否则有错误时显示alert。
        <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>
      ) : documents.length === 0 ? ( // 文档列表为空时显示上传引导。
        <div className="mt-4 rounded-xl bg-neutral-50 px-4 py-5">
          <p className="text-sm text-neutral-600">Upload a document in Chat and take a quiz to see your progress here.</p>
          <Link href="/dashboard/chat" className="mt-3 inline-flex text-sm font-medium text-coral-600 hover:underline">
            Go to Chat →
          </Link>
        </div>
      ) : data ? ( // 有选中文档数据时显示统计。
        <>
          {selectedTitle && <p className="mt-4 truncate text-xs font-medium text-neutral-500">{selectedTitle}</p>}
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: "Answers", value: String(data.totals.answered) },
              { label: "Accuracy", value: data.totals.accuracy === null ? "–" : `${Math.round(data.totals.accuracy * 100)}%` },
              { label: "Focus topics", value: String(data.review.length) },
              { label: "Mastered", value: String(data.mastered.length) },
            ].map((item) => ( // map逐项渲染统计卡片。
              <div key={item.label} className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5">
                <p className="text-xs text-neutral-500">{item.label}</p>
                <p className="mt-1 font-display text-3xl font-semibold text-neutral-900">{item.value}</p>
              </div>
            ))}
          </div>

          {topicGroup ? ( // 存在主题分组时显示主题列表。
            <div className="mt-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-neutral-900">{topicGroup.title}</h3>
                <Link href="/dashboard/progress" className="shrink-0 text-sm font-semibold text-coral-600 hover:underline">
                  Full progress →
                </Link>
              </div>
              <ul className="mt-2 divide-y divide-neutral-100">
                {topicGroup.topics.map((topic) => ( // map生成每一条主题行。
                  <li key={topic.topic} className="py-3">
                    {/* 第一行：主题名 + 状态标签（文字+颜色，不只靠颜色）。 */}
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-sm font-medium text-neutral-800">{topic.topic}</span>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle(topic.status)}`}>
                        {topic.status ? statusLabel[topic.status] ?? topic.status : "Not practised"}
                        {typeof topic.mastery === "number" ? ` · ${Math.round(topic.mastery * 100)}%` : ""}
                      </span>
                    </div>
                    {/* 第二行：掌握度进度条，只在有数据时显示。 */}
                    {typeof topic.mastery === "number" && (
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-200" aria-hidden="true">
                        <div className={`h-full rounded-full ${barColor(topic.status)}`} style={{ width: `${Math.round(topic.mastery * 100)}%` }} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-5 text-sm text-neutral-500">No topics are available for this document yet.</p>
          )}
        </>
      ) : null}
    </section>
  );
}
