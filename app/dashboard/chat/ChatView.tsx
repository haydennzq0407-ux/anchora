"use client";

import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react"; // 导入React生命周期、引用、状态Hook和拖拽事件类型。
import { useRouter } from "next/navigation"; // 导入客户端导航Hook。
import { createClient } from "@/lib/supabase/client"; // 导入浏览器数据库客户端工厂。
import DocumentPicker from "../DocumentPicker";
import DocumentRail from "./DocumentRail"; // 桌面端左侧文档栏。 // 导入文档选择组件。
import { useProcessedDocuments } from "../useProcessedDocuments"; // 导入文档列表和选中状态Hook。
import { ACCEPTED_FILES, UploadError, cleanupUnfinishedUploads, fileProblem, uploadAndProcess } from "@/lib/upload"; // 导入文件限制、错误类、清理、校验和上传函数。
import { buildQuizSummaryText } from "@/lib/quiz-summary"; // 导入测验结果摘要生成器。
import type { QuizConfirmCard } from "@/lib/chat"; // 仅导入测验确认卡片类型。
import ChatComposer from "./ChatComposer"; // 导入底部输入框组件。
import MessageBubble from "./MessageBubble"; // 导入消息气泡组件。
import { readChatStream } from "./chat-stream"; // 导入NDJSON流读取器。
import type { ChatMessage } from "./types"; // 仅导入聊天消息类型。

const MESSAGES_SENT = 10; // 每次请求最多附带的历史消息总数。
const MAX_MESSAGE_CHARS = 4000; // 单条消息正文截取上限。

const STARTERS = [ // 空聊天页面展示的建议问题数组。
  "Summarize the main ideas of this document.",
  "What are the key terms and what do they mean?",
  "What are the most important points to remember?",
];

// 快捷操作：label 是按钮文字，text 是实际发送的问题。
const QUICK_ACTIONS = [
  { label: "Explain simply", text: "Explain your last answer in simpler terms." },
  { label: "Summarize this section", text: "Summarize the key points from your last answer." },
  { label: "Quiz me on this", text: "Quiz me on this document." },
];

const primaryButton = // 共用主要按钮样式。
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-coral-600 px-5 text-sm font-semibold text-white transition hover:bg-coral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50  ";

const secondaryButton = // 共用次要按钮样式。
  "inline-flex h-10 items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 disabled:cursor-not-allowed disabled:opacity-50   ";

export default function ChatView() { // 默认导出聊天主界面客户端组件。
  const { documents, error: documentsError, selectedId, setSelectedId, addDocument } = useProcessedDocuments(); // 读取文档状态；error属性重命名为documentsError。

  const [messages, setMessages] = useState<ChatMessage[]>([]); // 聊天消息数组及更新函数。
  const [input, setInput] = useState(""); // 输入框文字状态。
  const [streaming, setStreaming] = useState(false); // 是否正在接收AI流式回答。
  const [uploading, setUploading] = useState(false); // 是否正在上传和处理文件。
  const [dragActive, setDragActive] = useState(false); // 拖入文件时是否显示拖放高亮。
  const [pendingFile, setPendingFile] = useState<File | null>(null); // 等待用户确认替换聊天文档的文件。
  const [generatingQuiz, setGeneratingQuiz] = useState(false); // 是否正在创建测验。
  const locked = uploading || generatingQuiz; // 任一后台操作进行时锁定会互相干扰的操作。

  const supabase = createClient(); // 创建浏览器Supabase客户端。
  const router = useRouter(); // 取得路由push方法。

  const idRef = useRef(0); // 保存消息ID递增计数器，不触发渲染。
  const runRef = useRef(0); // 请求序号；变化后旧流回调会被忽略。
  const abortRef = useRef<AbortController | null>(null); // 当前聊天请求的取消控制器。
  const uploadRunRef = useRef(0); // 上传序号，用于忽略过期上传回调。
  const fileInputRef = useRef<HTMLInputElement | null>(null); // 隐藏文件输入框DOM引用。
  const messagesRef = useRef<ChatMessage[]>([]); // 保存最新消息，供异步函数读取。
  const endRef = useRef<HTMLDivElement | null>(null); // 消息列表末尾DOM引用。
  const openedQuizzesRef = useRef(new Set<string>()); // Set记录已经自动打开过的测验消息ID。

  const newId = () => `m${++idRef.current}`; // 箭头函数生成新消息ID；++先递增计数。

  // Upload cards are shown in the conversation but are not part of it: they are never sent to the AI
  const chatMessages = messages.filter((m) => m.kind !== "upload"); // 排除上传进度卡片，它们不发送给AI。

  const patch = (id: string, change: Partial<ChatMessage> | ((m: ChatMessage) => Partial<ChatMessage>)) => // 定义按ID局部更新消息的函数；联合类型允许对象或回调。
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...(typeof change === "function" ? change(m) : change) } : m)) // map复制消息数组；只合并命中消息的变化字段。
    );

  // With cacheComponents, Next.js keeps this page mounted but hidden (React Activity) while the user
  // is on another route. The chat itself is kept (it lives in this page's state), but a running answer
  // is cancelled so it does not keep using the AI service in the background.
  useLayoutEffect(() => { // 页面隐藏或卸载时同步清理正在生成的回答。
    return () => { // effect返回卸载清理函数。
      runRef.current += 1; // 使当前流编号失效。
      abortRef.current?.abort(); // 如有请求则安全调用abort。
      abortRef.current = null; // 清空控制器引用。
      setStreaming(false); // 清除流式状态。

      // An upload or a quiz that is being created keeps running on the server, and this page keeps tracking it
      // in the background. When the student comes back the result is already there. Only a question waiting
      // for confirmation is dropped.
      setPendingFile(null); // 取消尚未确认的替换文件。

      setMessages((prev) => prev.map((m) => (m.stage ? { ...m, stage: undefined, stopped: true } : m))); // 将未完成消息标记停止并清除stage。
    };
  }, []);

  // Remove leftovers of earlier uploads that never finished (closed tab, lost connection).
  // Runs in the background; it never touches documents that were processed successfully.
  useEffect(() => { // 页面首次挂载时后台清理遗留上传。
    void cleanupUnfinishedUploads(); // void忽略清理Promise结果。
  }, []);

  useEffect(() => { // messages变化后同步最新值到ref。
    messagesRef.current = messages; // ref赋值不触发渲染。
  }, [messages]);

  // Start the quiz automatically when the ready state is visible in Chat. If the user
  // navigated elsewhere while it generated, React Activity resumes this effect on return.
  useEffect(() => { // 聊天页面中有就绪测验时自动打开测验路由。
    if (typeof window === "undefined" || window.location.pathname !== "/dashboard/chat") return; // SSR时没有window；非聊天路由不跳转。

    const ready = messages.find((m) => m.quizState?.status === "ready" && !openedQuizzesRef.current.has(m.id)); // 查找尚未自动打开的ready测验。
    if (!ready || ready.quizState?.status !== "ready") return;

    openedQuizzesRef.current.add(ready.id); // 标记避免重复跳转。
    router.push(`/dashboard/quiz/${ready.quizState.quizId}?from=chat`); // 带from=chat参数导航到测验。
  }, [messages, router]);

  // When the page is shown again (for example after finishing a quiz), look for results of quizzes that were
  // started from this chat and add a short summary to the conversation. This effect runs again every time
  // the page becomes visible.
  useEffect(() => { // 页面重新可见时检查从聊天发起的测验是否已完成。
    let cancelled = false; // 清理时阻止更新。

    async function checkQuizResults() { // 遍历当前聊天消息寻找已就绪测验。
      for (const message of messagesRef.current) { // 使用ref读取最新消息数组。
        const state = message.quizState;

        if (state?.status !== "ready") continue; // 只检查ready测验。

        try {
          const response = await fetch(`/api/quiz/${state.quizId}/result`); // 获取最近一次测验结果。
          const data = await response.json().catch(() => null); // 解析JSON；失败时null。

          if (cancelled || !response.ok || !data?.attempted) continue; // 已取消、请求失败或未作答则跳过。

          // Re-read the current state: it may have changed while we were waiting
          const current = messagesRef.current.find((m) => m.id === message.id)?.quizState; // 重新读取最新状态，避免覆盖并发更新。

          if (current?.status !== "ready" || current.summarisedAttemptId === data.attemptId) continue; // 只处理仍ready且尚未总结的attempt。

          patch(message.id, { quizState: { ...current, summarisedAttemptId: data.attemptId } }); // 标记attempt已摘要，避免重复追加。
          setMessages((prev) => [
            ...prev,
            { id: newId(), role: "assistant", content: buildQuizSummaryText(data), sources: [] },
          ]);
        } catch (error) {
          console.error(error);
        }
      }
    }

    checkQuizResults(); // 启动结果检查。

    return () => { // effect清理函数。
      cancelled = true; // 忽略尚未结束的查询。
    };
  }, []);

  // Keep the newest message in view
  useEffect(() => { // 消息变化后保持最新内容可见。
    endRef.current?.scrollIntoView?.({ block: "end" }); // 安全滚动到底部。
  }, [messages]);

  function resetChat() { // 清除聊天并取消当前回答。
    runRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setMessages([]);
    setInput("");
    setPendingFile(null);
  }

  function changeDocument(id: string) { // 切换聊天对应文档。
    resetChat(); // 一个聊天会话只关联一份文档。
    setSelectedId(id); // 保存新选择的文档ID。
  }

  function stop() { // 停止当前AI回答。
    abortRef.current?.abort(); // 有控制器时取消请求。
  }

  function openFilePicker() { // 打开隐藏的文件选择器。
    fileInputRef.current?.click(); // 安全触发DOM按钮点击。
  }

  function handlePickedFile(file: File) { // 用户选择或拖入文件时处理。
    if (streaming || locked) return; // 正在回答或后台锁定时不接收文件。

    const problem = fileProblem(file); // 检查扩展名和MIME类型。

    if (problem) { // 文件无效时添加失败上传卡片。
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: "assistant", kind: "upload", content: "", sources: [], fileName: file.name, uploadStatus: "failed", detail: problem },
      ]);
      return;
    }

    // A chat is about one document, so a new document means a new chat. Ask before clearing a real conversation.
    if (chatMessages.length > 0) { // 已有真实对话时先询问是否清空并换文档。
      setPendingFile(file); // 保存待确认文件。
      return; // 等待用户选择。
    }

    startUpload(file); // 空聊天直接开始上传。
  }

  function handleFileDrag(event: DragEvent<HTMLDivElement>) { // 拖拽事件判断是否包含文件。
    if (!event.dataTransfer.types.includes("Files")) return false; // 非文件拖拽不处理。
    event.preventDefault(); // 阻止浏览器默认打开文件。
    return true; // 标记为有效文件拖拽。
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) { // 处理拖放完成事件。
    if (!handleFileDrag(event)) return; // 非文件拖放立即退出。
    setDragActive(false); // 清除拖放高亮状态。

    if (streaming || locked) return;

    const files = Array.from(event.dataTransfer.files); // 将FileList转换成普通数组。
    if (files.length > 1) { // 一次只允许一个文件。
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: "assistant",
          kind: "upload",
          content: "",
          sources: [],
          fileName: "Multiple files",
          uploadStatus: "failed",
          detail: "Please drop one PDF or Word document at a time.",
        },
      ]);
      return;
    }

    if (files[0]) handlePickedFile(files[0]); // 有首个文件时复用选文件处理器。
  }

  async function startUpload(file: File) { // 上传文件并把进度显示在聊天记录中。
    resetChat(); // 新文档开始新的聊天内容。

    const run = ++uploadRunRef.current; // 递增上传序号并记录本次值。
    const isStale = () => run !== uploadRunRef.current; // 判断该上传是否已过期。

    const card: ChatMessage = { // 构造初始上传进度卡片。
      id: newId(),
      role: "assistant",
      kind: "upload",
      content: "",
      sources: [],
      fileName: file.name,
      uploadStatus: "uploading",
    };

    setMessages([card]); // 将新上传卡片作为当前聊天内容。
    setUploading(true); // 锁定输入区和其他上传操作。

    try {
      const result = await uploadAndProcess(supabase, file, (stage) => { // 上传库回调通知uploading/processing阶段。
        if (!isStale()) patch(card.id, { uploadStatus: stage }); // 仅更新仍有效的上传卡片。
      });

      if (isStale()) return; // 过期上传不更新界面。

      patch(card.id, { // 上传成功后更新卡片。
        uploadStatus: "done",
        fileName: result.title,
      });

      // The new document becomes the one this chat is about
      addDocument({ id: result.documentId, title: result.title }); // 将新文档加入选择列表并选中。
    } catch (error) { // 捕获上传或处理失败。
      if (isStale()) return; // 上传过期时不显示错误。

      const known = error instanceof UploadError; // instanceof判断是否为预期上传错误。
      if (!known) console.error(error); // 未知错误写入控制台。

      patch(card.id, { // 将进度卡片改为失败状态。
        uploadStatus: "failed",
        detail: "Upload failed. Please try again.",
      });
    } finally { // 无论成功失败都会收尾。
      if (!isStale()) setUploading(false); // 仅当前上传结束时解除锁定。
    }
  }

  async function handleGenerate(messageId: string, card: QuizConfirmCard) { // 用户确认后调用测验生成API。
    if (!selectedId || locked) return; // 未选文档或已锁定时不重复生成。

    patch(messageId, { quizState: { status: "generating" } }); // 更新聊天卡片为生成中。
    setGeneratingQuiz(true); // 锁定输入操作。

    try {
      // The same endpoint the Documents page uses. The student has just confirmed, so this is deliberate.
      const response = await fetch("/api/quiz/generate", { // 请求和文档页相同的测验接口。
        method: "POST", // POST提交生成请求。
        headers: { "Content-Type": "application/json" }, // 请求体使用JSON格式。
        body: JSON.stringify({ documentId: selectedId, count: card.count, ...(card.topicId ? { topicId: card.topicId } : {}) }),
      });

      const data = await response.json().catch(() => null); // 解析服务端JSON；失败时null。

      if (!response.ok || !data?.quiz?.id) { // HTTP错误或没有测验ID时将卡片置失败。
        patch(messageId, { quizState: { status: "failed", error: data?.error || "Failed to generate the quiz." } });
        return;
      }

      patch(messageId, { // 保存新测验ID、返回题数及请求题数。
        quizState: { status: "ready", quizId: data.quiz.id, returned: data.quiz.returned, requested: data.quiz.requested },
      });
    } catch (error) { // 捕获网络错误。
      console.error(error);
      patch(messageId, { quizState: { status: "failed", error: "Could not reach the server. Please try again." } });
    } finally { // 请求完成后解除锁定。
      setGeneratingQuiz(false); // 恢复聊天输入和其他操作。
    }
  }

  async function handleSend(raw: string) { // 发送用户问题并消费NDJSON回答流。
    const text = raw.trim(); // 清理输入首尾空白。

    if (!text || streaming || locked || !selectedId) return; // 空输入、处理中或未选择文档时退出。

    const run = ++runRef.current; // 给本次提问分配递增请求号。
    const isStale = () => run !== runRef.current; // 检查本次响应是否仍是当前请求。

    // Earlier messages for context. Answers that failed (and the question they belong to) are left out.
    const history = chatMessages // 从真实对话消息构造模型历史，排除上传卡片。
      .filter((m, i) => { // 排除失败的回答及对应问题。
        if (m.role === "assistant") return !m.error && m.content.trim() !== "";
        return !chatMessages[i + 1]?.error && chatMessages[i + 1]?.content.trim() !== "";
      })
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_CHARS) })) // 只发送role和截断后的content。
      .slice(-(MESSAGES_SENT - 1)); // 为最新问题预留一条，保留最多9条旧消息。

    const answer: ChatMessage = { id: newId(), role: "assistant", content: "", sources: [], stage: "thinking" }; // 预先创建助手占位消息。
    let requestedQuiz: QuizConfirmCard | null = null; // 保存流中出现的测验确认卡片。
    let streamErrored = false; // 标记是否收到流错误事件。

    setMessages((prev) => [...prev, { id: newId(), role: "user", content: text, sources: [] }, answer]); // 追加用户消息和助手占位消息。
    setInput(""); // 清空输入框。
    setStreaming(true); // 显示正在回答状态。

    const controller = new AbortController(); // 创建可取消请求控制器。
    abortRef.current = controller; // 保存控制器供停止按钮使用。

    try {
      const response = await fetch("/api/chat", { // 请求聊天流接口。
        method: "POST", // 使用POST。
        headers: { "Content-Type": "application/json" }, // 声明JSON正文。
        body: JSON.stringify({ // 序列化文档ID和历史消息。
          documentId: selectedId,
          messages: [...history, { role: "user", content: text.slice(0, MAX_MESSAGE_CHARS) }],
        }),
        signal: controller.signal, // 将取消信号传给fetch。
      });

      if (!response.ok || !response.body) { // HTTP失败或没有流正文时按普通JSON错误处理。
        const data = await response.json().catch(() => null); // 尝试解析错误响应体。
        if (!isStale()) {
          patch(answer.id, { stage: undefined, error: data?.error || "Something went wrong. Please try again." });
        }
        return;
      }

      let finished = false; // 是否收到done或error事件。
      let received = false; // 是否收到至少一个文本增量。

      await readChatStream(response.body, (event) => { // 逐个处理服务端流事件。
        if (isStale()) return false; // 请求过期时停止读取。

        if (event.type === "status" && event.stage) { // 收到阶段事件时更新助手状态。
          patch(answer.id, { stage: event.stage, ...(event.basis ? { basis: event.basis } : {}) });
        } else if (event.type === "card" && event.card) { // 收到卡片事件时保存卡片内容。
          const card = event.card;
          if (card.kind === "confirm_quiz") { // 保存测验确认卡并初始化测验状态。
            requestedQuiz = card;
            patch(answer.id, { card, quizState: { status: "generating" } });
          } else {
            patch(answer.id, { card });
          }
        } else if (event.type === "sources" && event.sources) { // 收到检索来源时更新来源列表。
          patch(answer.id, { sources: event.sources });
        } else if (event.type === "delta" && event.text) { // 收到文本片段时追加到助手正文。
          received = true;
          const text = event.text;
          patch(answer.id, (m) => ({ content: m.content + text, stage: "answering" })); // 函数式局部更新；旧正文加新片段。
        } else if (event.type === "done") { // 服务端完成事件。
          finished = true;
          patch(answer.id, { stage: undefined });
        } else if (event.type === "error") { // 服务端错误事件。
          finished = true;
          streamErrored = true;
          patch(answer.id, { stage: undefined, error: event.message || "Something went wrong." });
        }
      });

      if (!finished && !isStale()) { // 流意外结束时报告连接中断。
        patch(answer.id, {
          stage: undefined,
          error: received ? "The answer was interrupted." : "The connection closed before an answer arrived.",
        });
      }

      if (finished && requestedQuiz && !streamErrored && !isStale()) { // 成功流结束后自动执行已确认的测验生成。
        await handleGenerate(answer.id, requestedQuiz);
      }
    } catch (error) { // 捕获fetch或流读取异常。
      if (isStale()) return; // 旧请求的异常不影响当前界面。

      if (controller.signal.aborted) { // 用户按Stop时标记回答已停止。
        patch(answer.id, { stage: undefined, stopped: true });
      } else {
        console.error(error);
        patch(answer.id, { stage: undefined, error: "Could not reach the server. Please try again." });
      }
    } finally { // 当前请求结束后复位状态。
      if (!isStale()) { // 仅最新请求能清理当前UI状态。
        setStreaming(false); // 隐藏流式状态。
        abortRef.current = null; // 清空当前取消控制器。
      }
    }
  }

  const selectedTitle = documents?.find((d) => d.id === selectedId)?.title; // 安全查找选中文档标题。
  const hasDocuments = documents !== null && documents.length > 0; // 文档已加载且至少一份时为true。

  return ( // 渲染拖放区、标题、消息列表和输入框。
    <div
      className="relative lg:flex lg:gap-8"
      onDragEnter={(event) => { // 拖入时检测文件并启用高亮。
        if (handleFileDrag(event) && !streaming && !locked) setDragActive(true);
      }}
      onDragOver={handleFileDrag}
      onDragLeave={(event) => { // 离开容器时关闭拖放高亮。
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragActive(false);
      }}
      onDrop={handleDrop}
    >{/* 根容器接收拖放事件；className设定最大宽度和定位上下文。 */}
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILES}
        aria-label="Choose a document to upload"
        className="hidden"
        onChange={(event) => { // 文件选择变化时处理首个文件。
          const file = event.target.files?.[0];
          event.target.value = ""; // 清空原值，使用户可再次选择同一个文件。
          if (file) handlePickedFile(file);
        }}
      />{/* 隐藏文件选择框；accept限制文件类型；ref供上传按钮触发。 */}

      {/* 桌面端左侧文档栏：有已处理文档时显示。 */}

      {hasDocuments && documents && (

        <DocumentRail

          documents={documents}

          selectedId={selectedId}

          onSelect={changeDocument}

          onUpload={openFilePicker}

          disabled={locked || streaming}

        />

      )}

      {/* 右侧聊天内容列。 */}

      <div className="min-w-0 max-w-3xl flex-1">

      <div className="flex flex-wrap items-end justify-between gap-4">{/* 标题和控件横向/换行布局；两侧对齐并留间距。 */}
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight text-neutral-900">Chat</h1>
          <p className="mt-1.5 text-sm text-neutral-500">
            Ask questions about one of your documents. Answers show where they come from.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {documents && documents.length > 1 && ( // 多个文档时提供选择器。
            <div className="lg:hidden">
              <DocumentPicker
              ariaLabel="Choose a document for chat"
              options={documents}
              value={selectedId ?? ""}
              onChange={changeDocument}
              disabled={locked}
            />
            </div>
          )}

          <button type="button" onClick={resetChat} disabled={messages.length === 0 || locked} className={secondaryButton}>{/* 重置聊天；无消息或后台锁定时禁用。 */}
            New chat
          </button>
        </div>
      </div>

      {documents && documents.length === 1 && selectedTitle && ( // &&逐条件短路；仅单文档时展示标题。
        <p className="mt-3 text-sm font-medium text-neutral-700 lg:hidden">{selectedTitle}</p>
      )}

      {documentsError && ( // 有错误文本时显示可访问的错误提示。
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {documentsError}
        </p>
      )}

      {documents === null && !documentsError && ( // null表示加载中；!表示当前没有错误。
        <div className="mt-8 animate-pulse space-y-3" aria-busy="true" aria-label="Loading">
          <div className="h-16 rounded-2xl bg-neutral-200" />
          <div className="h-24 rounded-2xl bg-neutral-200" />
        </div>
      )}

      {documents && documents.length === 0 && ( // 文档列表已加载但为空时显示空状态。
        <>
          {messages.length > 0 && (
            <ol role="log" aria-live="polite" aria-label="Conversation" className="mt-8 space-y-4">
              {messages.map((message) => ( // map把每条消息转成气泡组件。
                <MessageBubble key={message.id} message={message} />
              ))}
            </ol>
          )}

          {!uploading && (
            <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center">
              <p className="text-sm font-medium text-neutral-900">No processed documents yet</p>
              <p className="mt-1 text-sm text-neutral-500">
                Upload a PDF or Word document and ask questions about it here.
              </p>
              <button type="button" onClick={openFilePicker} className={`${primaryButton} mt-5`}>
                Choose a file
              </button>
            </div>
          )}
        </>
      )}

      {hasDocuments && ( // 有可用文档时显示对话区域。
        <div className="mt-8">
          {messages.length > 0 && (
            <ol role="log" aria-live="polite" aria-label="Conversation" className="space-y-4">
              {messages.map((message) => ( // 遍历历史消息并渲染气泡。
                <MessageBubble key={message.id} message={message} />
              ))}
            </ol>
          )}

          {chatMessages.length === 0 && !locked && ( // 初始状态且未锁定时显示建议问题。
            <div
              className={`${messages.length > 0 ? "mt-4 " : ""}rounded-2xl border border-dashed border-coral-300 bg-coral-50 px-6 py-10 text-center `}
            >
              <p className="text-sm font-medium text-neutral-900">Ask about your document</p>
              <p className="mt-1 text-sm text-neutral-500">
                Try one of these, or type your own question.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {STARTERS.map((starter) => ( // 遍历预设问题，点击后发送。
                  <button
                    key={starter}
                    type="button"
                    onClick={() => handleSend(starter)}
                    disabled={streaming}
                    className="min-h-10 rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-700 transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 disabled:opacity-50"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={endRef} />

          {pendingFile && ( // 选中文件后先确认，以免替换当前对话。
            <div
              role="group"
              aria-label="Confirm upload"
              className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-800"
            >
              <p>
                Uploading &ldquo;{pendingFile.name}&rdquo; starts a new chat about that document. Your current chat
                will be cleared.
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => startUpload(pendingFile)} className={`${primaryButton} !h-8`}>
                  Upload and start a new chat
                </button>
                <button type="button" onClick={() => setPendingFile(null)} className={`${secondaryButton} !h-8`}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* 有对话后显示快捷操作，只是替你发送一句话，不新增任何逻辑。 */}

          {chatMessages.length > 0 && !locked && (

            <div className="mt-6 flex flex-wrap gap-2">

              {QUICK_ACTIONS.map((action) => (

                <button

                  key={action.label}

                  type="button"

                  onClick={() => handleSend(action.text)}

                  disabled={streaming}

                  className="min-h-10 rounded-full border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 disabled:opacity-50"

                >

                  {action.label}

                </button>

              ))}

            </div>

          )}

          <ChatComposer
            input={input}
            onInputChange={setInput}
            onSend={handleSend}
            onStop={stop}
            onUploadClick={openFilePicker}
            streaming={streaming}
            locked={locked}
            uploading={uploading}
            generatingQuiz={generatingQuiz}
            canSend={Boolean(selectedId)}
          />{/* 输入组件接收文本、发送、停止、上传等状态和回调。 */}
        </div>
      )}

      </div>

      {dragActive && ( // 拖入文件时显示覆盖层提示放开鼠标。
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-coral-600 bg-coral-50/90 p-6 text-center">
          <p className="text-sm font-medium text-coral-800">
            Drop one PDF or Word document to upload
          </p>
        </div>
      )}
    </div>
  );
}
