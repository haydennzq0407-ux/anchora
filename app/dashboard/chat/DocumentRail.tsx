"use client"; // 有点击事件，所以是客户端组件。

type RailDocument = { id: string; title: string };

type DocumentRailProps = {
  documents: RailDocument[]; // 已处理完成的文档列表。
  selectedId: string | null; // 当前聊天使用的文档。
  onSelect: (id: string) => void; // 切换文档（会清空当前对话，逻辑在 ChatView）。
  onUpload: () => void; // 打开文件选择器。
  disabled?: boolean; // 上传或生成测验期间禁用切换。
};

// 聊天页左侧文档栏：只在 lg 以上显示；更小的屏幕仍用原来的下拉选择器。
export default function DocumentRail({ documents, selectedId, onSelect, onUpload, disabled = false }: DocumentRailProps) {
  return (
    <aside aria-label="Documents" className="hidden w-56 shrink-0 lg:block">
      <div className="sticky top-6 flex max-h-[calc(100vh-3rem)] flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-neutral-900">Documents</h2>
          <button
            type="button"
            onClick={onUpload}
            disabled={disabled}
            aria-label="Upload a document"
            title="Upload a document"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-lg text-neutral-600 transition hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 disabled:opacity-50"
          >
            +
          </button>
        </div>

        {/* 文档列表：选中项白底加阴影，其余悬停变灰。 */}
        <ul className="space-y-1 overflow-y-auto">
          {documents.map((document) => {
            const active = document.id === selectedId;
            return (
              <li key={document.id}>
                <button
                  type="button"
                  onClick={() => onSelect(document.id)}
                  disabled={disabled || active}
                  aria-current={active ? "true" : undefined}
                  className={`flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 ${
                    active
                      ? "border border-neutral-200 bg-white font-semibold text-neutral-900 shadow-sm"
                      : "text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
                  }`}
                >
                  <span className="truncate">{document.title}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* 上传提示区：点击打开文件选择器；拖拽上传由整页处理。 */}
        <button
          type="button"
          onClick={onUpload}
          disabled={disabled}
          className="mt-2 rounded-xl border-2 border-dashed border-neutral-300 px-3 py-5 text-center text-xs leading-relaxed text-neutral-600 transition hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 disabled:opacity-50"
        >
          Drop a PDF or Word file here, or click to choose.
          <span className="mt-1 block text-neutral-500">Scanned PDFs without text can&rsquo;t be read yet.</span>
        </button>
      </div>
    </aside>
  );
}
