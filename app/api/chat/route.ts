import { createClient } from "@/lib/supabase/server"; // 导入服务端数据库客户端工厂。
import { fail } from "@/lib/api"; // 导入统一错误响应函数。
import { generateEmbedding } from "@/lib/openrouter"; // 导入查询文本向量生成函数。
import {
  ChatRequestSchema,
  TOP_K,
  buildAnswerMessages,
  buildRewriteMessages,
  buildSources,
  encodeEvent,
  friendlyError,
  prepareHistory,
  streamChatCompletion,
  type ChatEvent,
  type ModelMessage,
  type RetrievedChunk,
} from "@/lib/chat"; // 导入请求校验、检索常量、消息构造和流事件工具。
import { buildProgressText, buildTopicsText, routeMessage, type TopicRef } from "@/lib/assistant"; // 导入意图路由及进度/主题文本构造器。
import { MasteryDataError, loadMastery } from "@/lib/mastery-data"; // 导入掌握度读取函数和错误类。
import { buildSummaryText, ensureSummaries } from "@/lib/summaries"; // 导入摘要查询/生成函数和展示文本构造器。

export const maxDuration = 60; // 聊天Route最长执行秒数。

/**
 * 聊天助手。
 * 请求：{ documentId, messages: [{ role: "user" | "assistant", content }] }，最后一条必须是用户的。
 * 先判断用户想做什么（问文档、改写上一个答案、查进度、列主题、摘要、出题、其他），再分别处理。
 * 响应：每行一个 JSON 事件（status、card、sources、delta、done、error），所以可以边生成边显示。
 *
 * 出题在这里永远只是“提议”：返回一张确认卡片，用户点了确认，界面才会去调用出题接口。
 * 对话历史由浏览器每次带上来，服务器不保存任何聊天内容。
 */
export async function POST(request: Request) { // 聊天API异步POST处理器。
  const supabase = await createClient(); // 创建服务端Supabase客户端。

  // ---- 1. 登录和请求校验（这些错误用普通的 HTTP 状态码返回） ----
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(); // 解构当前登录用户和认证错误。

  if (authError || !user) { // 未登录时返回401。
    return fail("Please log in first.", 401);
  }

  const parsed = ChatRequestSchema.safeParse(await request.json().catch(() => null)); // 解析请求JSON并用schema安全校验。

  if (!parsed.success) { // 校验失败时返回400。
    return fail("Invalid request. Send a documentId and a list of messages that ends with your question.", 400);
  }

  const { documentId, messages } = parsed.data; // 从校验成功的数据中解构文档ID和消息数组。

  // ---- 2. 文档必须属于当前用户，并且已处理完成 ----
  const { data: document, error: documentError } = await supabase // 查文档并用用户ID限制权限。
    .from("documents")
    .select("id, processing_status")
    .eq("id", documentId)
    .eq("user_id", user.id)
    .maybeSingle(); // 没有匹配文档时返回null。

  if (documentError) { // 数据库错误时返回500。
    console.error("[chat] document query failed:", documentError);
    return fail("Unable to retrieve the document.", 500);
  }

  if (!document) { // 文档不存在或无权访问时返回404。
    return fail("Document not found.", 404);
  }

  if (document.processing_status !== "processed") { // 文档处理未完成时不允许聊天检索。
    return fail("This document has not finished processing.", 400);
  }

  // 这份文档的 topic：用来校验出题请求，也用来回答“有哪些主题”。按名字排序，保证编号列表稳定。
  const { data: topicRows, error: topicsError } = await supabase // 查询该文档的主题名称和ID。
    .from("topics")
    .select("id, name")
    .eq("document_id", document.id)
    .order("name", { ascending: true }); // 按名称升序以保持列表稳定。

  if (topicsError) { // 主题查询失败时返回500。
    console.error("[chat] topic query failed:", topicsError);
    return fail("Unable to retrieve the document topics.", 500);
  }

  const topics: TopicRef[] = (topicRows ?? []).map((t: { id: string; name: string }) => ({ id: t.id, name: t.name })); // null回退空数组；map映射到TopicRef类型。

  // ---- 3. 流式输出：判断意图、执行、回答都在流里面，出错时发 error 事件 ----
  const history = prepareHistory(messages); // 清理历史并限制长度。
  const abort = new AbortController(); // 创建可传给模型请求的取消控制器。
  request.signal.addEventListener("abort", () => abort.abort()); // 浏览器断开时同步取消上游请求。

  const encoder = new TextEncoder(); // 将字符串事件编码成UTF-8字节。

  const stream = new ReadableStream({ // 创建NDJSON响应流。
    async start(controller) { // start在流启动时运行；controller负责写入数据。
      const send = (event: ChatEvent) => { // 定义序列化并发送单条事件的小函数。
        try {
          controller.enqueue(encoder.encode(encodeEvent(event))); // JSON编码事件并放入流。
        } catch { // 浏览器连接关闭后enqueue可能失败。
          // 浏览器已经断开，无需再发
        }
      };

      // 不需要再调用模型的回答：一次性发出文字
      const sendText = (text: string) => { // 对不需模型生成的文字发送状态和文本事件。
        send({ type: "status", stage: "answering" }); // 通知界面进入回答阶段。
        send({ type: "delta", text }); // 发送完整文字作为一个增量事件。
      };

      try { // 根据路由结果执行对应动作。
        send({ type: "status", stage: "thinking" });

        const route = await routeMessage(history, topics); // 让路由模型判断用户意图。

        // ---------- 不需要搜索文档的几种请求 ----------
        if (route.action === "get_progress") { // 用户询问学习进度时读取统计。
          const data = await loadMastery(supabase, user.id, document.id); // 获取掌握度数据。
          sendText(buildProgressText(route.reply, data));
          send({ type: "card", card: { kind: "link", href: "/dashboard/progress", label: "Open the full progress page" } });
          send({ type: "done" });
          return;
        }

        if (route.action === "list_topics") { // 用户询问主题目录时直接生成文字。
          sendText(buildTopicsText(route.reply, topics));
          send({ type: "done" });
          return;
        }

        if (route.action === "summarize_document") { // 用户请求整篇或单主题摘要。
          // 摘要按主题保存在数据库里：已有就直接读取，缺的现在补上（旧文档、或处理时超时的）
          const summaries = await ensureSummaries(supabase, document.id, { budgetMs: 30_000 }); // 读取现有摘要并在预算内补全缺少项。
          sendText(buildSummaryText(route.reply, summaries, route.topic?.id ?? null));
          send({ type: "done" });
          return;
        }

        if (route.action === "generate_quiz") { // 出题动作先要求用户确认，不立即创建。
          sendText(route.reply || "Okay, I can make that quiz for you.");
          send({
            type: "card",
            card: {
              kind: "confirm_quiz",
              count: route.count,
              topicId: route.topic?.id ?? null,
              topicName: route.topic?.name ?? null,
            },
          });
          send({ type: "done" });
          return;
        }

        if (route.action === "none") { // 无需进一步处理时直接回复。
          sendText(route.reply);
          send({ type: "done" });
          return;
        }

        // ---------- 需要模型写回答的两种请求 ----------
        let answerMessages: ModelMessage[]; // 声明之后要发送给回答模型的消息数组。

        if (route.action === "rewrite_previous_answer") { // 仅改写旧回答时不做文档检索。
          // 不检索文档，直接改写上一个答案
          send({ type: "status", stage: "answering", basis: "previous_answer" });
          answerMessages = buildRewriteMessages(history); // 构造旧回答改写提示。
        } else {
          send({ type: "status", stage: "searching" });

          const embedding = await generateEmbedding(route.searchQuery); // 把搜索问题转为向量。

          const { data: found, error: searchError } = await supabase.rpc("match_chunks_in_document", { // 调数据库RPC做文档范围内的向量搜索。
            query_embedding: embedding,
            target_document_id: document.id,
            match_count: TOP_K,
          });

          if (searchError) { // 搜索错误通过流事件通知前端。
            console.error("[chat] document search failed:", searchError);
            send({ type: "error", message: "Searching the document failed. Please try again later." });
            return;
          }

          const chunks: RetrievedChunk[] = (found ?? []).map( // 空响应回退[]；映射数据库字段到RetrievedChunk。
            (row: { id: string; content: string; page_number: number | null }) => ({
              id: row.id,
              content: row.content,
              page_number: row.page_number,
            })
          );

          if (chunks.length === 0) { // 无相关片段时发送错误事件。
            send({ type: "error", message: "This document has no searchable content yet. Try processing it again." });
            return;
          }

          send({ type: "sources", sources: buildSources(chunks) }); // 先发送来源卡片数据。
          send({ type: "status", stage: "answering" });
          answerMessages = buildAnswerMessages(history, chunks);
        }

        let produced = false; // 用于检测模型是否至少输出一个文本片段。

        for await (const text of streamChatCompletion({ messages: answerMessages, signal: abort.signal })) { // 异步迭代模型输出流。
          produced = true; // 记录已收到正文。
          send({ type: "delta", text }); // 将片段发给浏览器。
        }

        if (!produced) { // 无正文时发送错误并停止。
          send({ type: "error", message: "The AI returned an empty answer. Please try again." });
          return;
        }

        send({ type: "done" });
      } catch (error) { // 捕获动作、数据库或模型错误。
        if (!abort.signal.aborted) { // 用户主动中止时不再发错误事件。
          console.error("[chat] failed:", error);
          send({ type: "error", message: error instanceof MasteryDataError ? error.message : friendlyError(error) });
        }
      } finally { // 无论成功或失败都关闭响应流。
        try { // controller可能已经关闭，所以关闭操作要保护。
          controller.close(); // 通知浏览器流结束。
        } catch { // 重复关闭时忽略错误。
          // 已经关闭
        }
      }
    },

    cancel() { // 浏览器取消读取流时调用。
      abort.abort(); // 中止底层模型请求。
    },
  });

  return new Response(stream, { // 创建以ReadableStream为正文的HTTP响应。
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8", // 告知客户端正文是逐行JSON文本。
      "Cache-Control": "no-store", // 禁止缓存流式聊天响应。
      "X-Accel-Buffering": "no", // 请求代理不要缓冲流数据。
    },
  });
}
