"use client"; // 复制按钮用到 useState。

import { useState } from "react";
import Link from "next/link"; // 导入站内链接组件。
import Spinner from "@/app/components/Spinner"; // 导入加载图标。
import type { LinkCard, QuizConfirmCard } from "@/lib/chat"; // 仅导入聊天卡片类型。
import type { ChatMessage, QuizState, Source } from "./types"; // 仅导入消息、测验状态和来源类型。

function sourceAnchor(messageId: string, n: number) { // 用消息ID和编号生成来源DOM锚点。
  return `source-${messageId}-${n}`; // 模板字符串插入两项数据。
}

// Open a source and bring it into view when its [n] badge is clicked
function openSource(messageId: string, n: number) { // 打开对应来源详情并滚动到可见区域。
  const element = document.getElementById(sourceAnchor(messageId, n)); // 按生成的id查找页面元素。
  const details = element?.querySelector("details"); // ?.安全查询其内部details节点。

  if (details) details.open = true; // 找到details时设置open属性展开。
  element?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
}

/** Shows the answer text, turning [1] [2] markers into small clickable badges */
function AnswerText({ message }: { message: ChatMessage }) { // 显示答案并把[数字]引用变成可点按钮。
  const parts = message.content.split(/(\[\d+\])/g); // 正则捕获方括号数字；split保留捕获组；g匹配全部。

  return (
    <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-neutral-800">
      {parts.map((part, i) => { // map逐段生成文本或引用按钮。
        const match = /^\[(\d+)\]$/.exec(part); // 检查整段是否只含引用编号；括号捕获数字。
        const n = match ? Number(match[1]) : 0; // 匹配时转数字，否则用0。

        // Only numbers that really exist become badges; anything else stays plain text
        if (match && message.sources.some((s) => s.n === n)) { // 仅真实存在的来源编号才渲染按钮。
          return (
            <button
              key={i}
              type="button"
              onClick={() => openSource(message.id, n)}
              aria-label={`Show source ${n}`}
              className="mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-coral-100 px-1 align-baseline text-xs font-semibold text-coral-800 transition hover:bg-coral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600"
            >
              {n}
            </button>
          );
        }

        return <span key={i}>{part}</span>; // 普通文字或无效编号按文本原样显示。
      })}
    </p>
  );
}

function SourceList({ message }: { message: ChatMessage }) { // 根据答案引用情况显示来源列表。
  const finished = message.stage === undefined; // 无stage代表流式回答完成。
  const cited = message.sources.filter((s) => message.content.includes(`[${s.n}]`)); // 仅保留正文中引用过的来源。

  const item = (s: Source) => ( // 定义单个来源列表项渲染函数。
    <li key={s.n} id={sourceAnchor(message.id, s.n)} className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-neutral-700">
          [{s.n}] {s.page !== null ? `Page ${s.page}` : "Document text"}
        </summary>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-neutral-600">
          {s.text}
        </p>
      </details>
    </li>
  );

  if (cited.length > 0) { // 有引用时展开显示被引用来源。
    return (
      <div className="mt-3">
        <p className="text-sm font-semibold text-neutral-600">Sources</p>
        <ul className="mt-1.5 space-y-1.5">{cited.map(item)}</ul>
      </div>
    );
  }

  // The answer cites nothing (for example "not found in the document"): keep the searched passages out of the way
  if (finished && message.sources.length > 0 && !message.error) { // 完成但未引用来源时折叠显示检索片段。
    return (
      <details className="mt-3">
        <summary className="cursor-pointer text-xs text-neutral-500">
          Passages searched ({message.sources.length})
        </summary>
        <ul className="mt-1.5 space-y-1.5">{message.sources.map(item)}</ul>
      </details>
    );
  }

  return null;
}

function UploadCard({ message }: { message: ChatMessage }) { // 渲染聊天中的上传状态卡片。
  const status = message.uploadStatus; // 读取上传阶段。
  const busy = status === "uploading" || status === "processing"; // 上传或处理时算忙碌状态。

  return (
    <li className="flex justify-start">
      <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-neutral-200 bg-white p-4">
        <p className="text-xs font-medium text-neutral-500">{message.fileName}</p>

        {busy && ( // 忙碌时显示加载动画和阶段文案。
          <p role="status" className="mt-1.5 flex items-center gap-2 text-sm text-neutral-600">
            <Spinner className="h-4 w-4" />
            {status === "uploading"
              ? "Uploading..."
              : "Finishing your upload..."}
          </p>
        )}

        {status === "done" && ( // 成功时显示绿色提示。
          <p className="mt-1.5 text-sm text-sage-700">
            Upload successful.
          </p>
        )}

        {status === "failed" && ( // 失败时显示错误提示及可能的文档链接。
          <p role="alert" className="mt-1.5 text-sm text-red-600">
            Upload failed. Please try again.{" "}
            {message.linkLabel && (
              <Link href="/dashboard/documents" className="font-medium underline underline-offset-4">
                {message.linkLabel}
              </Link>
            )}
          </p>
        )}
      </div>
    </li>
  );
}

function LinkCardView({ card }: { card: LinkCard }) { // 渲染服务器提供的普通链接卡片。
  return ( // 返回段落链接。
    <p className="mt-3 text-sm">
      <Link href={card.href} className="font-semibold text-coral-600 underline underline-offset-4">
        {card.label} &rarr;
      </Link>
    </p>
  );
}

function QuizCardView({ // 渲染聊天中出题确认/生成状态卡片。
  message,
}: { // props对象类型定义。
  message: ChatMessage;
}) {
  const card = message.card as QuizConfirmCard; // 类型断言消息卡片为测验确认卡片。
  const state: QuizState = message.quizState ?? { status: "generating" }; // 状态为空时默认生成中。
  const target = card.topicName ? `on \u201c${card.topicName}\u201d` : "on the whole document"; // 有主题名时显示主题，否则显示整篇文档。

  return (
    <div className="mt-3 rounded-xl border border-coral-200 bg-coral-50 px-3 py-3">
      {state.status === "generating" && (
        <p role="status" className="flex items-center gap-2 text-sm text-neutral-700">
          <Spinner className="h-4 w-4" />
          Generating your {card.count}-question quiz {target}. This can take a minute or more, please keep this page open.
        </p>
      )}

      {state.status === "ready" && (
        <p role="status" className="text-sm text-neutral-700">Your quiz is ready. Opening it now…</p>
      )}

      {state.status === "failed" && (
        <p role="alert" className="text-sm text-red-600">{state.error} You can ask me to generate the quiz again.</p>
      )}
    </div>
  );
}

// 复制回答：写入剪贴板，1.5 秒后恢复文字。
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 浏览器拒绝剪贴板权限时静默忽略。
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="mt-3 inline-flex h-9 items-center rounded-lg px-2.5 text-sm font-medium text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600"
    >
      {copied ? "Copied" : "Copy answer"}
    </button>
  );
}

export default function MessageBubble({ // 默认导出消息气泡组件。
  message,
}: { // props包含一条ChatMessage。
  message: ChatMessage;
}) {
  if (message.kind === "upload") { // 上传卡片走专用布局。
    return <UploadCard message={message} />;
  }

  if (message.role === "user") { // 用户消息靠右显示。
    return (
      <li className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-coral-600 px-4 py-2.5 text-sm leading-relaxed text-white">
          {message.content}
        </p>
      </li>
    );
  }

  const waiting = message.stage !== undefined && message.content === ""; // 有处理阶段但正文空时显示等待动画。

  return (
    <li className="flex justify-start">
      <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-neutral-200 bg-white p-4">
        {waiting && ( // 条件显示助手思考/搜索/回答阶段。
          <p role="status" className="flex items-center gap-2 text-sm text-neutral-500">
            <Spinner className="h-4 w-4" />
            {message.stage === "thinking" ? "Thinking..." : message.stage === "searching" ? "Searching the document..." : "Writing the answer..."}
          </p>
        )}

        {message.content !== "" && <AnswerText message={message} />}{/* 正文非空时显示可解析引用的答案。 */}

        {message.basis === "previous_answer" && message.content !== "" && ( // 旧答案改写时附加说明。
          <p className="mt-2 text-xs italic text-neutral-500">
            Based on my previous answer. The document was not searched again.
          </p>
        )}

        {message.stopped && ( // 用户中止时显示停止提示。
          <p className="mt-2 text-xs italic text-neutral-500">
            {message.content === "" ? "Stopped." : "Stopped before the answer was finished."}
          </p>
        )}

        {message.error && ( // 有错误文字时显示alert。
          <p role="alert" className="mt-2 text-sm text-red-600">
            {message.error}
          </p>
        )}

        <SourceList message={message} />

        {message.stage === undefined && message.content !== "" && <CopyButton text={message.content} />}{/* 渲染引用来源列表。 */}

        {message.card?.kind === "link" && <LinkCardView card={message.card} />}{/* 卡片类型为link时渲染链接卡片。 */}

        {message.card?.kind === "confirm_quiz" && <QuizCardView message={message} />}{/* 卡片类型为测验确认时渲染测验状态卡。 */}
      </div>
    </li>
  );
}
