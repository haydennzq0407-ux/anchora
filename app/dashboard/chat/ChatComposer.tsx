"use client";

const MAX_INPUT = 2000; // 输入框允许的最大字符数。

const primaryButton = // 主要发送按钮共用样式。
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-coral-600 px-5 text-sm font-semibold text-white transition hover:bg-coral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton = // 次要停止/上传按钮共用样式。
  "inline-flex h-9 items-center justify-center rounded-lg border border-neutral-200 px-3 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50";

type ChatComposerProps = { // 聊天输入组件的props类型。
  input: string;
  onInputChange: (value: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onUploadClick: () => void;
  streaming: boolean;
  locked: boolean;
  uploading: boolean;
  generatingQuiz: boolean;
  canSend: boolean; // a document is selected
};

export default function ChatComposer({ // 默认导出组件；解构props。
  input,
  onInputChange,
  onSend,
  onStop,
  onUploadClick,
  streaming,
  locked,
  uploading,
  generatingQuiz,
  canSend,
}: ChatComposerProps) { // 结束解构并声明类型。
  return ( // 返回表单和输入控件。
    <form
      className="sticky bottom-0 z-10 mt-6 bg-stone-50/95 pb-4 pt-3 backdrop-blur"
      onSubmit={(event) => { // 提交事件回调；event是表单事件。
        event.preventDefault(); // 阻止浏览器默认刷新提交。
        onSend(input); // 把当前输入文字交给父组件。
      }}
    >
      <label htmlFor="chat-input" className="sr-only">{/* htmlFor关联textarea的id；sr-only仅读屏可见。 */}
        Ask a question about the document
      </label>
      <div className="flex items-end gap-2 rounded-2xl border border-neutral-300 bg-white p-2 focus-within:border-coral-600 focus-within:ring-4 focus-within:ring-coral-600/15">{/* flex横向排列控件；items-end底部对齐；gap-2留间距。 */}
        <button
          type="button"
          onClick={onUploadClick}
          disabled={streaming || locked}
          aria-label="Upload a document"
          title="Upload a document"
          className={`${secondaryButton} !h-11 !w-11 !px-0`}
        >{/* 上传按钮；type=button防止提交表单；disabled绑定streaming/locked；onClick调用文件选择回调。 */}
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >{/* SVG回形针图标；尺寸、viewBox和stroke属性控制绘图。 */}
            <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
          </svg>
        </button>
        <textarea
          id="chat-input"
          value={input}
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={(event) => { // 键盘事件回调处理Enter快捷发送。
            // Enter sends, Shift+Enter adds a new line. Enter while choosing a character with an
            // input method (for example Chinese) must not send.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { // Enter且非Shift且非输入法组合输入时发送。
              event.preventDefault();
              onSend(input);
            }
          }}
          rows={2}
          maxLength={MAX_INPUT}
          disabled={locked}
          placeholder={
            uploading
              ? "Wait until the document is ready..."
              : generatingQuiz
                ? "Wait until the quiz is ready..."
                : "Ask a question about this document..."
          }
          className="min-h-[3rem] flex-1 resize-none rounded-lg border-0 bg-transparent px-2 py-2.5 text-[15px] text-neutral-900 placeholder:text-neutral-500 focus:outline-none"
        />{/* textarea受控value/onChange；rows/maxLength限制大小；disabled锁定；placeholder按上传/出题状态切换。 */}

        {streaming ? ( // 正在生成时显示停止按钮。
          <button type="button" onClick={onStop} className={secondaryButton + " !h-11"}>{/* 点击中止流；字符串+拼接覆盖高度样式。 */}
            Stop
          </button>
        ) : (
          <button type="submit" disabled={!input.trim() || !canSend || locked} className={primaryButton}>{/* submit提交表单；输入为空、无文档或锁定时禁用。 */}
            Send
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-neutral-600">{/* p为说明文字；mt-2上边距；text-xs小字灰色。 */}
        Answers come from your document and can still be wrong. Check the sources. This chat is not
        saved: it is cleared when you refresh the page.
      </p>
    </form>
  );
}
