import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { generateEmbedding } from "@/lib/openrouter";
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
} from "@/lib/chat";
import { buildProgressText, buildTopicsText, routeMessage, type TopicRef } from "@/lib/assistant";
import { MasteryDataError, loadMastery } from "@/lib/mastery-data";
import { buildSummaryText, ensureSummaries } from "@/lib/summaries";

export const maxDuration = 60;

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

/**
 * 聊天助手。
 * 请求：{ documentId, messages: [{ role: "user" | "assistant", content }] }，最后一条必须是用户的。
 * 先判断用户想做什么（问文档、改写上一个答案、查进度、列主题、摘要、出题、其他），再分别处理。
 * 响应：每行一个 JSON 事件（status、card、sources、delta、done、error），所以可以边生成边显示。
 *
 * 出题在这里永远只是“提议”：返回一张确认卡片，用户点了确认，界面才会去调用出题接口。
 * 对话历史由浏览器每次带上来，服务器不保存任何聊天内容。
 */
export async function POST(request: Request) {
  const supabase = await createClient();

  // ---- 1. 登录和请求校验（这些错误用普通的 HTTP 状态码返回） ----
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return fail("Please log in first.", 401);
  }

  const parsed = ChatRequestSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return fail("Invalid request. Send a documentId and a list of messages that ends with your question.", 400);
  }

  const { documentId, messages } = parsed.data;

  // ---- 2. 文档必须属于当前用户，并且已处理完成 ----
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("id, processing_status")
    .eq("id", documentId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (documentError) {
    console.error("[chat] document query failed:", documentError);
    return fail("Unable to retrieve the document.", 500);
  }

  if (!document) {
    return fail("Document not found.", 404);
  }

  if (document.processing_status !== "processed") {
    return fail("This document has not finished processing.", 400);
  }

  // 这份文档的 topic：用来校验出题请求，也用来回答“有哪些主题”。按名字排序，保证编号列表稳定。
  const { data: topicRows, error: topicsError } = await supabase
    .from("topics")
    .select("id, name")
    .eq("document_id", document.id)
    .order("name", { ascending: true });

  if (topicsError) {
    console.error("[chat] topic query failed:", topicsError);
    return fail("Unable to retrieve the document topics.", 500);
  }

  const topics: TopicRef[] = (topicRows ?? []).map((t: { id: string; name: string }) => ({ id: t.id, name: t.name }));

  // ---- 3. 流式输出：判断意图、执行、回答都在流里面，出错时发 error 事件 ----
  const history = prepareHistory(messages);
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: ChatEvent) => {
        try {
          controller.enqueue(encoder.encode(encodeEvent(event)));
        } catch {
          // 浏览器已经断开，无需再发
        }
      };

      // 不需要再调用模型的回答：一次性发出文字
      const sendText = (text: string) => {
        send({ type: "status", stage: "answering" });
        send({ type: "delta", text });
      };

      try {
        send({ type: "status", stage: "thinking" });

        const route = await routeMessage(history, topics);

        // ---------- 不需要搜索文档的几种请求 ----------
        if (route.action === "get_progress") {
          const data = await loadMastery(supabase, user.id, document.id);
          sendText(buildProgressText(route.reply, data));
          send({ type: "card", card: { kind: "link", href: "/dashboard/progress", label: "Open the full progress page" } });
          send({ type: "done" });
          return;
        }

        if (route.action === "list_topics") {
          sendText(buildTopicsText(route.reply, topics));
          send({ type: "done" });
          return;
        }

        if (route.action === "summarize_document") {
          // 摘要按主题保存在数据库里：已有就直接读取，缺的现在补上（旧文档、或处理时超时的）
          const summaries = await ensureSummaries(supabase, document.id, { budgetMs: 30_000 });
          sendText(buildSummaryText(route.reply, summaries, route.topic?.id ?? null));
          send({ type: "done" });
          return;
        }

        if (route.action === "generate_quiz") {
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

        if (route.action === "none") {
          sendText(route.reply);
          send({ type: "done" });
          return;
        }

        // ---------- 需要模型写回答的两种请求 ----------
        let answerMessages: ModelMessage[];

        if (route.action === "rewrite_previous_answer") {
          // 不检索文档，直接改写上一个答案
          send({ type: "status", stage: "answering", basis: "previous_answer" });
          answerMessages = buildRewriteMessages(history);
        } else {
          send({ type: "status", stage: "searching" });

          const embedding = await generateEmbedding(route.searchQuery);

          const { data: found, error: searchError } = await supabase.rpc("match_chunks_in_document", {
            query_embedding: embedding,
            target_document_id: document.id,
            match_count: TOP_K,
          });

          if (searchError) {
            console.error("[chat] document search failed:", searchError);
            send({ type: "error", message: "Searching the document failed. Please try again later." });
            return;
          }

          const chunks: RetrievedChunk[] = (found ?? []).map(
            (row: { id: string; content: string; page_number: number | null }) => ({
              id: row.id,
              content: row.content,
              page_number: row.page_number,
            })
          );

          if (chunks.length === 0) {
            send({ type: "error", message: "This document has no searchable content yet. Try processing it again." });
            return;
          }

          send({ type: "sources", sources: buildSources(chunks) });
          send({ type: "status", stage: "answering" });
          answerMessages = buildAnswerMessages(history, chunks);
        }

        let produced = false;

        for await (const text of streamChatCompletion({ messages: answerMessages, signal: abort.signal })) {
          produced = true;
          send({ type: "delta", text });
        }

        if (!produced) {
          send({ type: "error", message: "The AI returned an empty answer. Please try again." });
          return;
        }

        send({ type: "done" });
      } catch (error) {
        if (!abort.signal.aborted) {
          console.error("[chat] failed:", error);
          send({ type: "error", message: error instanceof MasteryDataError ? error.message : friendlyError(error) });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // 已经关闭
        }
      }
    },

    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
