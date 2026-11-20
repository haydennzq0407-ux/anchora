import "pdf-parse/worker";
import { NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";

import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/api";
import { generateEmbeddings } from "@/lib/openrouter";
import { buildChunks, type PageText } from "@/lib/chunking";
import { extractDocxPages } from "@/lib/docx";
import { assignTopics } from "@/lib/topics";
import { ensureSummaries } from "@/lib/summaries";
import { discardDocument } from "@/lib/documents-cleanup";

// 处理大文件可能超过默认的函数执行时间。
// Vercel 开启 Fluid compute 时 Hobby/Pro 都可以设到 300 秒；没开则 Hobby 最多只有 60 秒。
export const maxDuration = 300;

// 留 8 秒余量给收尾，避免被平台强制中断（要小于 maxDuration）
const TIME_LIMIT_MS = (300 - 8) * 1000;

const EMBED_BATCH_SIZE = 16;
const INSERT_BATCH_SIZE = 50;

// 带 HTTP 状态码的"可预期错误"，消息可以直接显示给用户
class ProcessingError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const supabase = await createClient();

  // 1. 登录检查
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }

  // 2. 读取并校验 documentId
  const body = await request.json().catch(() => null);
  const documentId = body?.documentId;

  if (typeof documentId !== "string" || !isUuid(documentId)) {
    return NextResponse.json({ error: "A valid documentId is required." }, { status: 400 });
  }

  // 3. 确认文档属于当前用户
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("id, title, file_name, file_type, storage_path, processing_status")
    .eq("id", documentId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (documentError) {
    console.error("Document query failed:", documentError);
    return NextResponse.json({ error: "Unable to retrieve the document." }, { status: 500 });
  }

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  // 4. "抢锁"：只有状态不是 processing 时才能开始处理，防止重复点击造成并发
  const { data: locked, error: lockError } = await supabase
    .from("documents")
    .update({ processing_status: "processing", error_message: null })
    .eq("id", document.id)
    .eq("user_id", user.id)
    .neq("processing_status", "processing")
    .select("id");

  if (lockError) {
    console.error("Failed to lock document:", lockError);
    return NextResponse.json({ error: "Failed to update document status." }, { status: 500 });
  }

  if (!locked || locked.length === 0) {
    return NextResponse.json(
      { error: "This document is already being processed." },
      { status: 409 }
    );
  }

  // 5. 真正的处理流程：任何一步失败都会进入 catch，把状态改成 failed
  try {
    // 5.1 下载文件
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("study-documents")
      .download(document.storage_path);

    if (downloadError || !fileData) {
      console.error("Download failed:", downloadError);
      throw new ProcessingError("Failed to download the file.");
    }

    const buffer = Buffer.from(await fileData.arrayBuffer());

    // 5.2 提取文字：PDF 按页提取；Word 文档没有页码，整份作为一段连续文字
    const isDocx = document.file_type === "docx";
    let pages: PageText[];

    if (isDocx) {
      try {
        pages = await extractDocxPages(buffer);
      } catch (error) {
        console.error("DOCX parsing failed:", error);
        throw new ProcessingError(
          "Failed to read this Word document. Make sure it is a valid .docx file.",
          400
        );
      }
    } else {
      const parser = new PDFParse({ data: buffer });

      try {
        const result = await parser.getText();
        pages = result.pages;
      } catch (error) {
        console.error("PDF parsing failed:", error);
        throw new ProcessingError(
          "Failed to read this PDF. The file may be damaged or password protected.",
          400
        );
      } finally {
        await parser.destroy();
      }
    }

    // 5.3 切块（带页码）
    const chunks = buildChunks(pages);

    if (chunks.length === 0) {
      throw new ProcessingError(
        isDocx
          ? "No readable text was found in this Word document."
          : "No readable text was found. This may be a scanned PDF (images only).",
        400
      );
    }

    // 5.4 分批生成 embedding
    const rows: {
      document_id: string;
      chunk_index: number;
      content: string;
      page_number: number | null;
      topic_id?: string;
      embedding: number[];
    }[] = [];

    for (let start = 0; start < chunks.length; start += EMBED_BATCH_SIZE) {
      const batch = chunks.slice(start, start + EMBED_BATCH_SIZE);
      let embeddings: number[][];

      try {
        embeddings = await generateEmbeddings(batch.map((c) => c.content));
      } catch (embeddingError) {
        console.error("Embedding failed:", embeddingError);
        throw new ProcessingError("The embedding service is not responding. Please try again in a moment.", 502);
      }

      batch.forEach((chunk, i) => {
        rows.push({
          document_id: document.id,
          chunk_index: start + i,
          content: chunk.content,
          page_number: chunk.pageNumber,
          embedding: embeddings[i],
        });
      });
    }

    // 5.5 给每个 chunk 分配 topic（失败时自动退化为整份文档一个 topic）
    const { topicNames, chunkTopic } = await assignTopics(
      chunks,
      document.title || document.file_name
    );

    // 5.6 embedding 和 topic 都准备好后，才删除旧数据并写入新数据

    const { error: deleteError } = await supabase
      .from("document_chunks")
      .delete()
      .eq("document_id", document.id);

    if (deleteError) {
      console.error("Delete old chunks failed:", deleteError);
      throw new ProcessingError("Failed to remove old document chunks.");
    }

    // 旧 topic 一并清掉（chunks 已删除，不会有残留引用）
    const { error: deleteTopicsError } = await supabase
      .from("topics")
      .delete()
      .eq("document_id", document.id);

    if (deleteTopicsError) {
      console.error("Delete old topics failed:", deleteTopicsError);
      throw new ProcessingError("Failed to remove old topics.");
    }

    const { data: insertedTopics, error: topicInsertError } = await supabase
      .from("topics")
      .insert(
        topicNames.map((name) => ({
          document_id: document.id,
          user_id: user.id,
          name,
        }))
      )
      .select("id, name");

    if (topicInsertError || !insertedTopics) {
      console.error("Insert topics failed:", topicInsertError);
      throw new ProcessingError("Failed to save topics.");
    }

    const topicIdByName = new Map<string, string>(
      insertedTopics.map((t: { id: string; name: string }) => [t.name, t.id])
    );

    rows.forEach((row, i) => {
      row.topic_id = topicIdByName.get(topicNames[chunkTopic[i]]);
    });

    for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) {
      const { error: insertError } = await supabase
        .from("document_chunks")
        .insert(rows.slice(start, start + INSERT_BATCH_SIZE));

      if (insertError) {
        console.error("Insert chunks failed:", insertError);
        throw new ProcessingError("Failed to save document chunks.");
      }
    }

    // 5.7 标记完成
    const { error: doneError } = await supabase
      .from("documents")
      .update({ processing_status: "processed", error_message: null })
      .eq("id", document.id)
      .eq("user_id", user.id);

    if (doneError) {
      console.error("Failed to mark processed:", doneError);
      throw new ProcessingError("Chunks were saved, but the status update failed.");
    }

    // 5.8 按主题生成摘要。文档此时已经是 processed：摘要失败或超时都不影响文档，
    //     没生成完的会在聊天里被问到“总结”时继续补。留出时间余量，避免超过 maxDuration。
    const summaryBudgetMs = Math.min(25_000, TIME_LIMIT_MS - (Date.now() - startedAt));
    let summaryCount = 0;

    if (summaryBudgetMs >= 8_000) {
      const summaries = await ensureSummaries(supabase, document.id, { reset: true, budgetMs: summaryBudgetMs });
      summaryCount = summaries.topics.filter((t) => t.summary).length;
    }

    return NextResponse.json({
      success: true,
      documentId: document.id,
      fileName: document.file_name,
      pageCount: isDocx ? null : pages.length,
      chunkCount: chunks.length,
      topicCount: topicNames.length,
      summaryCount,
    });
  } catch (error) {
    console.error("Document processing failed:", error);

    const message =
      error instanceof ProcessingError ? error.message : "Failed to process the document.";
    const status = error instanceof ProcessingError ? error.status : 500;

    // 第一次处理就失败：这次上传没有成功，不在后端留下任何东西（文件、记录、chunks、topics 全部删除）。
    // 只有从没处理成功过的文档才会这样；曾经处理成功的文档不能因为一次失败就被删掉。
    if (document.processing_status !== "processed") {
      const discarded = await discardDocument(supabase, user.id, document);

      if (discarded) {
        return NextResponse.json({ error: message, discarded: true }, { status });
      }
      // 没删干净：落到下面标记为 failed，之后的清扫会再试
    }

    // 关键：无论哪里出错，都不要让文档永远停在 processing
    await supabase
      .from("documents")
      .update({ processing_status: "failed", error_message: message })
      .eq("id", document.id)
      .eq("user_id", user.id);

    return NextResponse.json({ error: message }, { status });
  }
}
