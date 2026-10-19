// 搜索表单要管理输入、加载状态和结果，因此在浏览器端运行。
"use client";

import { useState, type FormEvent } from "react";

// 与 /api/search 返回的单个匹配文档片段对应。
type SearchResult = {
  id: string;
  document_id: string;
  content: string;
  page_number: number | null;
  similarity: number;
};

// API 成功时含 results；失败时可以返回 error。
type SearchResponse = {
  success?: boolean;
  error?: string;
  resultCount?: number;
  results?: SearchResult[];
};

// 语义搜索 UI：发送问题到服务器并展示相似度最高的文本片段。
export default function SemanticSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchedQuery, setSearchedQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // 表单提交处理：校验问题、调用 API，并更新页面状态。
  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // 去除首尾空格，避免空白字符被当作有效搜索词。
    const trimmedQuery = query.trim();

    // 空问题不发送网络请求，同时清理前一次查询的展示结果。
    if (!trimmedQuery) {
      setError("Please enter a question to search.");
      setResults([]);
      setSearchedQuery("");
      return;
    }

    setLoading(true);
    setError("");
    setResults([]);
    setSearchedQuery(trimmedQuery);

    try {
      // 将问题以 JSON POST 请求发送给服务端的 embedding/向量搜索 API。
      const response = await fetch("/api/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: trimmedQuery,
        }),
      });

      const data: SearchResponse = await response.json();

      // 非 2xx 状态转成异常，由 catch 统一显示给用户。
      if (!response.ok) {
        throw new Error(data.error || "Search failed.");
      }

      // API 没返回 results 时显示空数组。
      setResults(data.results ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while searching."
      );
    } finally {
      // 请求成功或失败都会结束加载状态。
      setLoading(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900/50">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-50">
          Search your study materials
        </h2>

        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Ask a question and find relevant content in your processed documents.
        </p>
      </div>

      {/* 搜索输入与按钮组成表单，回车也可以触发提交。 */}
      <form onSubmit={handleSearch} className="mt-5">
        <label
          htmlFor="semantic-search-query"
          className="text-sm font-medium text-neutral-700 dark:text-neutral-300"
        >
          Your question
        </label>

        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="semantic-search-query"
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="e.g. Explain ERP systems"
            className="min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
          />

          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Searching..." : "Search"}
          </button>
        </div>
      </form>

      {/* 错误信息通过 alert 角色让辅助技术及时播报。 */}
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </p>
      )}

      {!loading &&
        !error &&
        searchedQuery &&
        results.length === 0 && (
          <p className="mt-5 rounded-xl bg-neutral-50 p-4 text-sm text-neutral-600 dark:bg-neutral-800/60 dark:text-neutral-300">
            No matching content found. Try another question or check that your
            documents have been processed.
          </p>
        )}

      {/* 有匹配片段时显示相似度、正文和可选页码。 */}
      {results.length > 0 && (
        <div className="mt-6">
          <p className="mb-4 text-sm text-neutral-500 dark:text-neutral-400">
            Found {results.length} matching chunks.
          </p>

          <div className="space-y-4">
            {results.map((result, index) => (
              <article
                key={result.id}
                className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    Result {index + 1}
                  </h3>

                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
                    Similarity: {result.similarity.toFixed(3)}
                  </span>
                </div>

                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-neutral-700 dark:text-neutral-300">
                  {result.content}
                </p>

                {result.page_number !== null && (
                  <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
                    Page {result.page_number}
                  </p>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
