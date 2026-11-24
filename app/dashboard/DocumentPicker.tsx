"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react"; // 导入副作用、引用、状态Hook和键盘事件类型。

type DocumentOption = { id: string; title: string }; // 下拉列表单项：唯一ID和标题。

type DocumentPickerProps = { // 组件props对象类型。
  options: DocumentOption[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  disabled?: boolean;
};

export default function DocumentPicker({ // 默认导出组件；解构传入的props。
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
}: DocumentPickerProps) { // 结束解构并标注props类型。
  const [open, setOpen] = useState(false); // 下拉是否展开；初始关闭。
  const [query, setQuery] = useState(""); // 搜索输入状态，初始空。
  const containerRef = useRef<HTMLDivElement | null>(null); // 保存外层div的DOM引用。
  const triggerRef = useRef<HTMLButtonElement | null>(null); // 主触发按钮DOM引用。
  const searchRef = useRef<HTMLInputElement | null>(null); // 搜索框DOM引用。
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]); // 每个选项按钮DOM引用数组。

  const selected = options.find((document) => document.id === value); // find按ID查找当前选中文档。
  const filteredOptions = options.filter((document) => // filter保留标题含搜索词的文档。
    document.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  );

  useEffect(() => { // 展开状态改变后执行聚焦副作用。
    if (open) searchRef.current?.focus(); // 打开时安全地把焦点放入搜索框。
  }, [open]);

  useEffect(() => { // 监听页面点击以支持点击外部关闭。
    function closeOnOutsideClick(event: PointerEvent) { // PointerEvent表示鼠标/触摸指针事件。
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) { // 确认目标是DOM节点且不在组件内。
        setOpen(false);
        setQuery("");
      }
    }

    document.addEventListener("pointerdown", closeOnOutsideClick); // 注册全局指针按下监听。
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick); // 卸载时移除同一个监听函数。
  }, []);

  function chooseDocument(id: string) { // 选择文档后的统一处理函数。
    onChange(id); // 通知父组件新ID。
    setOpen(false); // 收起菜单。
    setQuery(""); // 清除搜索词。
    triggerRef.current?.focus(); // 安全地将键盘焦点还给触发按钮。
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) { // 搜索输入框键盘处理器；<>内是泛型元素类型。
    if (event.key === "Escape") { // Escape关闭菜单并还焦点。
      event.preventDefault();
      setOpen(false);
      setQuery("");
      triggerRef.current?.focus();
    } else if (event.key === "ArrowDown" && filteredOptions.length > 0) { // 向下键且有结果时进入第一个选项。
      event.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (event.key === "Enter" && filteredOptions.length === 1) { // 唯一结果时回车直接选择。
      event.preventDefault();
      chooseDocument(filteredOptions[0].id);
    }
  }

  function handleOptionKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) { // 选项按钮的方向键处理器；index为列表索引。
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setQuery("");
      triggerRef.current?.focus();
    } else if (event.key === "ArrowDown") { // 下移焦点，但不越过最后一项。
      event.preventDefault();
      optionRefs.current[Math.min(index + 1, filteredOptions.length - 1)]?.focus();
    } else if (event.key === "ArrowUp") { // 上移焦点；首项上移回搜索框。
      event.preventDefault();
      if (index === 0) searchRef.current?.focus();
      else optionRefs.current[index - 1]?.focus();
    }
  }

  return ( // 返回自定义下拉选择器。
    <div ref={containerRef} className="relative w-full max-w-xs">{/* 外层定位容器；ref绑定DOM；relative供菜单绝对定位；宽度全宽且限制最大值。 */}
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${ariaLabel}: ${selected?.title ?? "Select a document"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if ((event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") && !open) {
            event.preventDefault();
            setOpen(true);
          } else if (event.key === "Escape" && open) {
            setOpen(false);
          }
        }}
        className={`flex h-11 w-full items-center gap-2.5 rounded-xl border bg-white px-3.5 text-left shadow-sm outline-none transition disabled:cursor-not-allowed disabled:opacity-60  ${
          open
            ? "border-indigo-400 ring-4 ring-indigo-500/10  "
            : "border-neutral-200 hover:border-neutral-300  "
        }`}
      >{/* button是触发控件；aria属性供读屏理解listbox状态；disabled禁用；onClick/onKeyDown绑定交互。 */}
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">{/* 固定尺寸图标盒；flex居中；颜色类设置浅紫底和深紫字。 */}
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6" />
            <path d="M8 13h8M8 17h5" />
          </svg>
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-800">{/* 当前标题；允许收缩并截断；flex-1占余宽。 */}
          {selected?.title ?? "Select a document"}
        </span>
        <svg
          className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >{/* svg绘制下拉箭头；open状态时rotate-180旋转；aria-hidden标记为装饰。 */}
          <path d="m7 10 5 5 5-5" />
        </svg>
      </button>

      {open && ( // open为true时条件渲染弹出菜单。
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-3rem))] overflow-hidden rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl shadow-neutral-900/10 ring-1 ring-black/5">{/* absolute贴右；z-50置顶；任意宽度表达式限制视口；其余类设置溢出、圆角、边框、底色、内距和阴影。 */}
          <div className="relative px-1 pb-2">
            <svg className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search documents..."
              aria-label="Search documents"
              className="h-10 w-full rounded-xl border border-neutral-200 bg-neutral-50 pl-9 pr-3 text-sm text-neutral-800 outline-none transition placeholder:text-neutral-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
            />{/* 搜索输入框；value受控；onChange更新query；onKeyDown处理键盘；placeholder/aria-label提供提示和读屏标签。 */}
          </div>

          <div role="listbox" aria-label={ariaLabel} className="max-h-64 space-y-1 overflow-y-auto">{/* role声明列表框；aria-label命名；最大高64并允许纵向滚动。 */}
            {filteredOptions.length > 0 ? filteredOptions.map((document, index) => { // 有结果时map每项生成选项按钮，否则显示空提示。
              const isSelected = document.id === value;
              return (
                  <button
                  key={document.id}
                  ref={(element) => { optionRefs.current[index] = element; }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => chooseDocument(document.id)}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                  className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition ${
                    isSelected
                      ? "bg-indigo-50 text-indigo-700  "
                      : "text-neutral-700 hover:bg-neutral-50  "
                  }`}
                  >{/* key唯一标识；ref缓存按钮节点；role=option；aria-selected报告选择状态；点击/按键绑定处理器。 */}
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${isSelected ? "bg-white text-indigo-600  " : "bg-neutral-100 text-neutral-500  "}`}>{/* 条件类名根据isSelected切换图标底色。 */}
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <path d="M14 2v6h6" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1 break-words leading-snug" title={document.title}>{document.title}{/* 标题可换行；title悬停提示完整名称；花括号插入文档标题。 */}</span>
                  {isSelected && (
                    <svg className="h-4 w-4 shrink-0 text-indigo-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m5 12 4 4L19 6" />
                    </svg>
                  )}
                </button>
              );
            }) : (
              <p className="px-3 py-8 text-center text-sm text-neutral-500">
                No documents match “{query}”.
              </p>
            )}
          </div>
          <p className="px-3 pt-2 text-[11px] text-neutral-400">{/* 页脚显示文档总数；px/pt设间距；text类控制字号颜色。 */}
            {options.length} {options.length === 1 ? "document" : "documents"}
          </p>
        </div>
      )}
    </div>
  );
}
