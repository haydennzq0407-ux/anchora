// 注册 pdf-parse 使用的 worker，PDFParse 会用它解析 PDF 页面内容。
import "pdf-parse/worker";
import { NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";

import { createClient } from "@/lib/supabase/server";
import { generateEmbeddings } from "@/lib/openrouter";
import { buildChunks } from "@/lib/chunking";
import { assignTopics } from "@/lib/topics";

// PDF 下载、解析、模型调用和批量入库可能耗时较长，声明执行时间上限为 60 秒。
export const maxDuration = 60;

// 检查客户端传入的 documentId 格式，避免无效 ID 进入数据库查询。
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// embedding API 每批最多发送 16 个 chunk；数据库插入每批最多 50 行。
const EMBED_BATCH_SIZE = 16;
const INSERT_BATCH_SIZE = 50;

// 带 HTTP 状态码的可预期业务错误，message 可安全返回给用户。
class ProcessingError extends Error {
  status: number;

  // 未显式指定时默认按服务器内部错误 500 处理。
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

export async function POST(request: Request) {
  // 服务端客户端会使用当前请求的 Supabase 会话 cookie。
  const supabase = await createClient();

  // 1. 登录检查：未认证用户不能处理文档。
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }

  // 2. 解析 JSON 正文，并校验必填 documentId。
  const body = await request.json().catch(() => null);
  const documentId = body?.documentId;

  if (typeof documentId !== "string" || !UUID_PATTERN.test(documentId)) {
    return NextResponse.json({ error: "A valid documentId is required." }, { status: 400 });
  }

  // 3. 按 ID 和 user_id 双重筛选，确认文档属于当前用户。
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("id, title, file_name, storage_path")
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

  // 4. 原子地把状态更新为 processing，相当于抢锁，防止重复请求同时处理同一文档。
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

  // 5. 处理主流程：下载 PDF、抽取文字、切块、生成向量/主题并存数据库。
  // 任一步抛错都会进入 catch，将文档状态更新为 failed。
  try {
    // 5.1 从私有 Storage bucket 下载该文档对应的 PDF。
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("study-documents")
      .download(document.storage_path);

    if (downloadError || !fileData) {
      console.error("Download failed:", downloadError);
      throw new ProcessingError("Failed to download the PDF.");
    }

    // 把浏览器 Blob 转成 Node Buffer，供 PDF 解析器读取。
    const buffer = Buffer.from(await fileData.arrayBuffer());

    // 5.2 按页提取 PDF 文字；finally 保证解析器资源被释放。
    const parser = new PDFParse({ data: buffer });
    let pages: { num: number; text: string }[];

    try {
      const result = await parser.getText();
      pages = result.pages;
    } finally {
      await parser.destroy();
    }

    // 5.3 按句子把各页文字切成 chunks，并保留每块起始页码。
    const chunks = buildChunks(pages);

    if (chunks.length === 0) {
      throw new ProcessingError(
        "No readable text was found. This may be a scanned PDF (images only).",
        400
      );
    }

    // 5.4 对每个 chunk 生成向量，后续语义搜索会比较这些向量。
    const rows: {
      document_id: string;
      chunk_index: number;
      content: string;
      page_number: number;
      topic_id?: string;
      embedding: number[];
    }[] = [];

    for (let start = 0; start < chunks.length; start += EMBED_BATCH_SIZE) {
      const batch = chunks.slice(start, start + EMBED_BATCH_SIZE);
      const embeddings = await generateEmbeddings(batch.map((c) => c.content));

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

    // 5.5 让模型把文档分成主题；失败时 assignTopics 会退化成单一主题。
    const { topicNames, chunkTopic } = await assignTopics(
      chunks,
      document.title || document.file_name
    );

    // 5.6 新 embedding/topic 准备好后，删除该文档旧 chunks 与 topics，再写入新数据。

    const { error: deleteError } = await supabase
      .from("document_chunks")
      .delete()
      .eq("document_id", document.id);

    if (deleteError) {
      console.error("Delete old chunks failed:", deleteError);
      throw new ProcessingError("Failed to remove old document chunks.");
    }

    // 旧 chunks 已移除，因此也清理它们关联的旧 topics。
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

    // 将刚写入的主题名对应到数据库生成的 topic ID。
    const topicIdByName = new Map(insertedTopics.map((t) => [t.name, t.id as string]));

    rows.forEach((row, i) => {
      row.topic_id = topicIdByName.get(topicNames[chunkTopic[i]]);
    });

    // 分批插入 chunks，避免一次数据库请求携带过多行。
    for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) {
      const { error: insertError } = await supabase
        .from("document_chunks")
        .insert(rows.slice(start, start + INSERT_BATCH_SIZE));

      if (insertError) {
        console.error("Insert chunks failed:", insertError);
        throw new ProcessingError("Failed to save document chunks.");
      }
    }

    // 5.7 所有数据成功写入后，才将文档状态标记为 processed。
    const { error: doneError } = await supabase
      .from("documents")
      .update({ processing_status: "processed", error_message: null })
      .eq("id", document.id)
      .eq("user_id", user.id);

    if (doneError) {
      console.error("Failed to mark processed:", doneError);
      throw new ProcessingError("Chunks were saved, but the status update failed.");
    }

    return NextResponse.json({
      success: true,
      documentId: document.id,
      fileName: document.file_name,
      pageCount: pages.length,
      chunkCount: chunks.length,
      topicCount: topicNames.length,
    });
  } catch (error) {
    console.error("Document processing failed:", error);

    const message =
      error instanceof ProcessingError ? error.message : "Failed to process the document.";
    const status = error instanceof ProcessingError ? error.status : 500;

    // 无论哪一步失败，都尽力把状态改为 failed，避免文档永久停在 processing。
    await supabase
      .from("documents")
      .update({ processing_status: "failed", error_message: message })
      .eq("id", document.id)
      .eq("user_id", user.id);

    return NextResponse.json({ error: message }, { status });
  }
}
