"use client";

import { useEffect, useLayoutEffect, useState } from "react"; // 导入React副作用、布局副作用和状态Hook。
import Link from "next/link"; // 导入站内导航组件。
import { createClient } from "@/lib/supabase/client"; // 导入浏览器Supabase客户端工厂。
import { cleanupUnfinishedUploads } from "@/lib/upload"; // 导入清理未完成上传的函数。

type Document = { // 当前页面所需的数据库文档字段类型。
  id: string;
  title: string;
  file_name: string;
  file_type: string;
  storage_path: string;
  processing_status: string;
  error_message: string | null;
  created_at: string;
};

export default function DocumentsPage() { // 默认导出客户端文档页面组件。
  const [documents, setDocuments] = useState<Document[]>([]); // 文档列表状态；初始为空数组。
  const [loading, setLoading] = useState(true); // 加载状态初始为true。
  const [query, setQuery] = useState(""); // 搜索框文字。
  const [filter, setFilter] = useState<"all" | "processed" | "processing">("all"); // 状态筛选。
  const [pendingDelete, setPendingDelete] = useState<Document | null>(null); // 等待确认删除的文档。
  const [message, setMessage] = useState(""); // 页面提示文本，初始为空。
  const supabase = createClient(); // 创建浏览器端Supabase客户端。

  // With cacheComponents, Next.js keeps this page mounted but hidden (React Activity) while
  // the user is on another route, so its state survives. Clear old banners when the page is hidden.
  useLayoutEffect(() => { // React提交DOM时执行布局副作用。
    return () => { // 返回卸载清理函数。
      setMessage(""); // 页面隐藏或卸载时清除旧提示。
    };
  }, []);

  // Load the user's documents once when the page first opens
  useEffect(() => { // 页面首次挂载时异步加载用户文档。
    let cancelled = false; // 防止卸载后更新React状态。

    async function loadDocuments() { // 定义异步加载函数。
      try { // 捕获认证、查询等异常。
        // Get the currently logged-in user
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser(); // 等待当前用户并解构user和错误。

        if (userError || !user) { // 查询用户出错或没有登录时提示。
          if (!cancelled) setMessage("You must be logged in.");
          if (!cancelled) setLoading(false);
          return;
        }

        // First remove leftovers of uploads that never finished, so they are not listed
        await cleanupUnfinishedUploads(); // 先清除之前遗留的未完成上传。

        // Get documents belonging to the current user
        const { data, error } = await supabase // 查询当前用户文档列表。
          .from("documents")
          .select( // 指定要读取的数据库字段。
            "id, title, file_name, file_type, storage_path, processing_status, error_message, created_at"
          )
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }); // 按创建时间倒序，最新文档在前。

        if (error) { // 数据库查询失败时记录并显示错误。
          console.error(error);
          if (!cancelled) setMessage(error.message);
          if (!cancelled) setLoading(false);
          return;
        }

        if (!cancelled) setDocuments(data ?? []); // 组件仍在时保存数据；??没有数据则设空数组。
      } catch (error) { // 捕获非Supabase返回式异常。
        console.error(error);
        if (!cancelled) setMessage("Something went wrong.");
      }

      if (!cancelled) setLoading(false); // 结束加载状态。
    }

    void loadDocuments(); // 启动Promise任务；void忽略其返回值。

    return () => { // useEffect卸载清理。
      cancelled = true; // 标记请求结果已过期。
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDelete(document: Document) { // 删除按钮处理器；参数为目标文档。
    setPendingDelete(null); // 已在页面内确认过：关闭确认卡后继续删除。

    try { // 先删Storage文件，再删数据库记录。
      // Delete the file from Supabase Storage
      const { error: storageError } = await supabase.storage // 访问Supabase Storage。
        .from("study-documents")
        .remove([document.storage_path]); // remove接收路径数组；删除该文档文件。

      if (storageError) { // 存储删除失败则显示错误并停止。
        console.error(storageError);
        setMessage(storageError.message);
        return;
      }

      // Delete the document record from the database
      const { error: databaseError } = await supabase // 删除documents表中的记录。
        .from("documents")
        .delete()
        .eq("id", document.id);

      if (databaseError) { // 数据库删除失败时停止后续状态更新。
        console.error(databaseError);
        setMessage(databaseError.message);
        return;
      }

      // Remove the deleted document from the page
      setDocuments((currentDocuments) => // 函数式更新，使用最新状态值。
        currentDocuments.filter(
          (item) => item.id !== document.id
        )
      );

      setMessage("Document deleted successfully!"); // 设置成功提示。

    } catch (error) { // 捕获意外异常。
      console.error(error);
      setMessage("Something went wrong.");
    }
  }

    async function handleView(document: Document) { // 打开或下载文件的异步处理器。
      try { // 请求短期签名URL。
          const { data, error } = await supabase.storage // 访问文件存储。
          .from("study-documents")
          .createSignedUrl(document.storage_path, 60); // 为路径生成有效60秒的临时访问链接。

          if (error) { // 链接生成失败时显示错误。
          console.error(error);
          setMessage(error.message);
          return;
          }

          window.open(data.signedUrl, "_blank"); // 在新浏览器标签页打开临时URL。
      } catch (error) { // 捕获网络或浏览器异常。
          console.error(error);
          setMessage("Unable to open the document.");
      }
    }

  const statusStyles: Record<string, { label: string; badge: string; dot: string }> = { // 状态字典：每种状态映射文字、徽章类和圆点类。
    uploaded: {
      label: "Uploaded",
      badge: "bg-neutral-100 text-neutral-600  ",
      dot: "bg-neutral-400",
    },
    processing: {
      label: "Processing",
      badge: "bg-amber-50 text-amber-700  ",
      dot: "bg-amber-500 animate-pulse",
    },
    processed: {
      label: "Processed",
      badge: "bg-sage-100 text-sage-800  ",
      dot: "bg-sage-600",
    },
    failed: {
      label: "Failed",
      badge: "bg-red-50 text-red-700  ",
      dot: "bg-red-500",
    },
  };

  // Every success message in this page contains "successfully"; anything else is an error.
  const isSuccess = /successfully/i.test(message); // 用正则检查成功提示；i忽略大小写。

  // 先按状态筛选，再按名称搜索（只在浏览器里过滤，不请求服务器）。
  const filteredDocuments = documents.filter((item) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "processed" && item.processing_status === "processed") ||
      (filter === "processing" && (item.processing_status === "processing" || item.processing_status === "uploaded"));
    const text = query.trim().toLocaleLowerCase();
    const matchesQuery =
      text === "" || item.title.toLocaleLowerCase().includes(text) || item.file_name.toLocaleLowerCase().includes(text);
    return matchesFilter && matchesQuery;
  });

  const filterOptions = [
    { value: "all", label: "All" },
    { value: "processed", label: "Processed" },
    { value: "processing", label: "Processing" },
  ] as const;

  const actionButton = // 复用的按钮基础样式字符串。
    "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 disabled:cursor-not-allowed disabled:opacity-50";

  return ( // 根据loading、message和documents渲染不同页面状态。
    <div>{/* 根容器；div是通用区块元素。 */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">{/* flex-col纵向排列；sm:flex-row小屏起横向；items/justify控制对齐；gap-4控制间距。 */}
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight text-neutral-900">{/* h1为主标题；text-2xl字号；font-semibold字重；tracking-tight字距；text-neutral-900颜色。 */}
            My Documents
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500">{/* p为段落；mt-1.5上边距；text-sm字号；text-neutral-500文字颜色。 */}
            View your uploaded study documents.{!loading && documents.length > 0 ? ` ${documents.length} in total.` : ""}
          </p>
        </div>

        <Link
          href="/dashboard/chat"
          className="inline-flex h-11 shrink-0 items-center rounded-xl bg-coral-600 px-5 text-sm font-semibold text-white transition hover:bg-coral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 focus-visible:ring-offset-2"
        >{/* href指定聊天路由；className设按钮外观；Link执行站内导航。 */}
          Upload in Chat{/* 按钮文案：在聊天页上传。 */}
        </Link>
      </div>

      {!loading && documents.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <label className="min-w-[14rem] flex-1">
            <span className="sr-only">Search documents</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by file name"
              className="h-11 w-full rounded-xl border border-neutral-400 bg-white px-4 text-[15px] text-neutral-900 outline-none transition placeholder:text-neutral-500 focus:border-coral-600 focus:ring-4 focus:ring-coral-600/15"
            />
          </label>
          <div role="group" aria-label="Filter by status" className="flex gap-2">
            {filterOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                aria-pressed={filter === option.value}
                className={`h-11 rounded-xl border px-4 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 ${
                  filter === option.value
                    ? "border-coral-600 bg-coral-50 text-coral-800"
                    : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {!loading && message && ( // 仅加载结束且提示非空时渲染提示段落。
        <p
          role={isSuccess ? "status" : "alert"}
          className={`mt-6 rounded-lg border px-3 py-2 text-sm ${
            isSuccess
              ? "border-sage-200 bg-sage-50 text-sage-800   "
              : "border-red-200 bg-red-50 text-red-700   "
          }`}
        >{/* role按成功/错误切换辅助技术状态；模板字符串按isSuccess选颜色类。 */}
          {message}{/* 插入提示文字状态。 */}
        </p>
      )}

      {loading && ( // loading为真时渲染骨架屏列表。
        <div className="mt-8 space-y-3" aria-busy="true" aria-label="Loading documents">{/* div容器；mt-8上边距；space-y-3子项纵向间距；aria属性说明正在加载文档。 */}
          {[0, 1, 2].map((i) => ( // 数组map生成三条骨架；i是各项索引。
            <div
              key={i}
              className="h-[88px] animate-pulse rounded-2xl border border-neutral-200 bg-white"
            />
          ))}
        </div>
      )}

      {!loading && !message && documents.length === 0 && ( // 加载结束、无提示且文档数为0时显示空状态。
        <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center">{/* margin、边框、内距及text-center控制空状态卡片布局。 */}
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
            </svg>
          </div>
          <p className="mt-4 text-sm font-medium text-neutral-900">
            No documents yet
          </p>
          <p className="mt-1 text-sm text-neutral-500">
            You have not uploaded any documents yet.
          </p>
          <Link
            href="/dashboard/chat"
            className="mt-5 inline-flex h-11 items-center rounded-xl bg-coral-600 px-5 text-sm font-semibold text-white transition hover:bg-coral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 focus-visible:ring-offset-2"
          >
            Upload your first document in Chat
          </Link>
        </div>
      )}

      {pendingDelete && (
        <div role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5">
          <p className="font-display text-lg font-semibold text-neutral-900">Delete {pendingDelete.file_name}?</p>
          <p className="mt-1 text-sm text-neutral-700">
            This removes the file, its topics and your quiz history for it. This cannot be undone.
          </p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => handleDelete(pendingDelete)}
              className="inline-flex h-11 items-center rounded-xl bg-red-700 px-5 text-sm font-semibold text-white transition hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="inline-flex h-11 items-center rounded-xl border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {!loading && documents.length > 0 && (
        <ul className="mt-6 divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white px-6">
          {filteredDocuments.length === 0 && (
            <li className="py-10 text-center text-sm text-neutral-600">No documents match your search.</li>
          )}
          {filteredDocuments.map((document) => { // map逐文档创建li；花括号回调允许先计算状态。
            const status = // 读取状态样式；未知状态时使用右侧默认对象。
              statusStyles[document.processing_status] ?? {
                label: document.processing_status,
                badge: "bg-neutral-100 text-neutral-600  ",
                dot: "bg-neutral-400",
              };
            return ( // 返回一个文档列表项。
              <li
                key={document.id}
                className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"
              >{/* li是列表项；key提供稳定身份；class类控制卡片、响应式排列、边框、背景和间距。 */}
                <div className="flex min-w-0 items-center gap-4">{/* 文件图标和信息横向排列；min-w-0允许文字截断。 */}
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-coral-100 text-[11px] font-bold uppercase tracking-wide text-coral-800">
                    {document.file_type}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-neutral-900">{/* h2为文档标题；truncate溢出省略；其余类控制字号、字重、颜色。 */}
                        {document.title}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.badge}`}
                      >{/* className模板字符串拼接status.badge颜色类。 */}
                        <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />{/* 圆点尺寸/圆角和status.dot状态类。 */}
                        {status.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-neutral-500">
                      {document.file_name} ·{" "}
                      {new Date(document.created_at).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                    {document.processing_status === "failed" && document.error_message && ( // 只对失败且有错误说明的记录显示错误段落。
                      <p className="mt-1 text-xs text-red-600">
                        {document.error_message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">{/* 操作按钮区域；flex横排；shrink-0防止收缩；gap-2留间隔。 */}
                  <button
                    type="button"
                    onClick={() => handleView(document)}
                    className={`${actionButton} border border-neutral-200 text-neutral-700 hover:bg-neutral-50   `}
                  >{/* type=button不提交表单；onClick绑定handleView；className复用actionButton。 */}
                    {document.file_type === "docx" ? "Download" : "View PDF"}{/* 三元表达式：DOCX下载，其余查看PDF。 */}
                  </button>

                  <button
                    type="button"
                    onClick={() => setPendingDelete(document)}
                    className={`${actionButton} text-red-600 hover:bg-red-50  `}
                  >{/* onClick调用handleDelete；className设置红色删除按钮。 */}
                    Delete{/* 显示删除操作文字。 */}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {/* 底部提示：上传在聊天页完成。 */}
      {!loading && documents.length > 0 && (
        <div className="mt-6 rounded-2xl border-2 border-dashed border-neutral-300 px-6 py-8 text-center">
          <p className="font-display text-lg font-semibold text-neutral-900">Add another document</p>
          <p className="mt-1 text-sm text-neutral-600">
            Upload a PDF or Word file in Chat. Scanned PDFs without text can&rsquo;t be read yet.
          </p>
          <Link
            href="/dashboard/chat"
            className="mt-4 inline-flex h-11 items-center rounded-xl border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600"
          >
            Upload in Chat
          </Link>
        </div>
      )}
    </div>
  );
}
