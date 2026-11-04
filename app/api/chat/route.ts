import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { generateEmbedding } from "@/lib/openrouter";
import {
  ChatRequestSchema,
  TOP_K,
  analyzeMessage,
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

export const maxDuration = 60;

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

/**
 * 针对一份文档的问答。
 * 请求：{ documentId, messages: [{ role: "user" | "assistant", content }] }，最后一条必须是用户的。
 * 响应：每行一个 JSON 事件（status、sources、delta、done、error），所以可以边生成边显示。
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

  // ---- 3. 流式输出：检索和生成都在流里面，出错时发 error 事件 ----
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

      try {
        send({ type: "status", stage: "searching" });

        // 先判断这句话是什么：是在问文档，还是只是要改写上一个答案（翻译、缩短……）
        const analysis = await analyzeMessage(history);

        let answerMessages: ModelMessage[];

        if (analysis.kind === "about_previous_answer") {
          // 不检索文档，直接改写上一个答案
          send({ type: "status", stage: "answering", basis: "previous_answer" });
          answerMessages = buildRewriteMessages(history);
        } else {
          const embedding = await generateEmbedding(analysis.searchQuery);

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

        for await (const text of streamChatCompletion({
          messages: answerMessages,
          signal: abort.signal,
        })) {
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
          send({ type: "error", message: friendlyError(error) });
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
