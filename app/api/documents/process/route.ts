import "pdf-parse/worker"; // 注册PDF解析库所需的worker副作用。
import { NextResponse } from "next/server"; // 导入JSON响应工具。
import { PDFParse } from "pdf-parse"; // 导入PDF文档解析类。

import { createClient } from "@/lib/supabase/server"; // 导入服务端数据库客户端工厂。
import { isUuid } from "@/lib/api"; // 导入UUID格式检查函数。
import { generateEmbeddings } from "@/lib/openrouter"; // 导入批量向量生成函数。
import { buildChunks, type PageText } from "@/lib/chunking"; // 导入切块函数和页文本类型。
import { extractDocxPages } from "@/lib/docx"; // 导入Word文本提取函数。
import { assignTopics } from "@/lib/topics"; // 导入主题分配函数。
import { ensureSummaries } from "@/lib/summaries"; // 导入摘要补全和保存函数。
import { discardDocument } from "@/lib/documents-cleanup"; // 导入失败时彻底删除文档的函数。

// 处理大文件可能超过默认的函数执行时间。
// Vercel 开启 Fluid compute 时 Hobby/Pro 都可以设到 300 秒；没开则 Hobby 最多只有 60 秒。
export const maxDuration = 300; // 平台允许此处理接口运行最多300秒。

// 留 8 秒余量给收尾，避免被平台强制中断（要小于 maxDuration）
const TIME_LIMIT_MS = (300 - 8) * 1000; // 以毫秒表示并预留8秒收尾时间。

const EMBED_BATCH_SIZE = 16; // 每次生成向量的文本块数。
const INSERT_BATCH_SIZE = 50; // 每次批量写入数据库的行数。

// 带 HTTP 状态码的"可预期错误"，消息可以直接显示给用户
class ProcessingError extends Error { // 自定义可预期处理错误；附带HTTP状态码。
  status: number;

  constructor(message: string, status = 500) { // 默认状态500；参数status可覆盖。
    super(message); // 初始化父类错误消息。
    this.status = status; // 保存响应状态码。
  }
}

export async function POST(request: Request) { // 导出处理文档解析和索引的POST接口。
  const startedAt = Date.now(); // 记录开始时间用于估算剩余执行预算。
  const supabase = await createClient(); // 创建服务端Supabase客户端。

  // 1. 登录检查
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(); // 读取当前登录用户。

  if (userError || !user) { // 无有效用户时返回401。
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }

  // 2. 读取并校验 documentId
  const body = await request.json().catch(() => null); // 解析JSON；无效正文回退null。
  const documentId = body?.documentId; // ?.安全读取文档ID。

  if (typeof documentId !== "string" || !isUuid(documentId)) { // ID必须为UUID字符串。
    return NextResponse.json({ error: "A valid documentId is required." }, { status: 400 });
  }

  // 3. 确认文档属于当前用户
  const { data: document, error: documentError } = await supabase // 查询属于当前用户的文档元数据。
    .from("documents")
    .select("id, title, file_name, file_type, storage_path, processing_status")
    .eq("id", documentId)
    .eq("user_id", user.id)
    .maybeSingle(); // 查询不到时返回null。

  if (documentError) { // 数据库错误时返回500。
    console.error("Document query failed:", documentError);
    return NextResponse.json({ error: "Unable to retrieve the document." }, { status: 500 });
  }

  if (!document) { // 文档不存在或无权访问时返回404。
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  // 4. "抢锁"：只有状态不是 processing 时才能开始处理，防止重复点击造成并发
  const { data: locked, error: lockError } = await supabase // 条件更新状态作为并发锁。
    .from("documents")
    .update({ processing_status: "processing", error_message: null })
    .eq("id", document.id)
    .eq("user_id", user.id)
    .neq("processing_status", "processing") // 仅锁定尚未处于processing状态的行。
    .select("id"); // 返回被更新行以判断是否抢锁成功。

  if (lockError) { // 锁更新失败时返回500。
    console.error("Failed to lock document:", lockError);
    return NextResponse.json({ error: "Failed to update document status." }, { status: 500 });
  }

  if (!locked || locked.length === 0) { // 没有更新行说明已有任务在处理。
    return NextResponse.json(
      { error: "This document is already being processed." },
      { status: 409 }
    );
  }

  // 5. 真正的处理流程：任何一步失败都会进入 catch，把状态改成 failed
  try { // 后续步骤执行解析、切块、向量化和保存。
    // 5.1 下载文件
    const { data: fileData, error: downloadError } = await supabase.storage // 从Storage下载原始文件。
      .from("study-documents")
      .download(document.storage_path);

    if (downloadError || !fileData) { // 下载失败或没有文件对象时抛出处理错误。
      console.error("Download failed:", downloadError);
      throw new ProcessingError("Failed to download the file.");
    }

    const buffer = Buffer.from(await fileData.arrayBuffer()); // 读取文件字节并转换成Node Buffer。

    // 5.2 提取文字：PDF 按页提取；Word 文档没有页码，整份作为一段连续文字
    const isDocx = document.file_type === "docx"; // 根据数据库类型判断是否Word文件。
    let pages: PageText[]; // 声明解析后按页组织的文字数组。

    if (isDocx) { // Word文档走mammoth提取路径。
      try { // 尝试读取DOCX内容。
        pages = await extractDocxPages(buffer); // 提取Word文本并等待完成。
      } catch (error) { // Word解析失败时记录并抛出400类型错误。
        console.error("DOCX parsing failed:", error);
        throw new ProcessingError(
          "Failed to read this Word document. Make sure it is a valid .docx file.",
          400
        );
      }
    } else {
      const parser = new PDFParse({ data: buffer }); // 创建PDF解析器并传入二进制数据。

      try { // 尝试提取PDF页面文字。
        const result = await parser.getText(); // 等待解析结果。
        pages = result.pages; // 保存按页切分的结果。
      } catch (error) { // PDF解析错误时返回客户端可读消息。
        console.error("PDF parsing failed:", error);
        throw new ProcessingError(
          "Failed to read this PDF. The file may be damaged or password protected.",
          400
        );
      } finally { // 无论成功失败都释放解析器资源。
        await parser.destroy(); // 等待销毁完成。
      }
    }

    // 5.3 切块（带页码）
    const chunks = buildChunks(pages); // 将页面文字切成带来源页码的文本块。

    if (chunks.length === 0) { // 没有可读文字时按文件类型返回解释。
      throw new ProcessingError(
        isDocx
          ? "No readable text was found in this Word document."
          : "No readable text was found. This may be a scanned PDF (images only).",
        400
      );
    }

    // 5.4 分批生成 embedding
    const rows: { // 创建稍后批量插入数据库的行数组类型。
      document_id: string;
      chunk_index: number;
      content: string;
      page_number: number | null;
      topic_id?: string;
      embedding: number[];
    }[] = []; // []表示数组；初始无行。

    for (let start = 0; start < chunks.length; start += EMBED_BATCH_SIZE) { // 按固定批量大小遍历chunks。
      const batch = chunks.slice(start, start + EMBED_BATCH_SIZE); // 截取本轮chunk子数组。
      let embeddings: number[][]; // 声明本批文本向量结果。

      try { // 请求生成本批embedding向量。
        embeddings = await generateEmbeddings(batch.map((c) => c.content)); // 提取每个chunk.content传给向量API。
      } catch (embeddingError) { // 向量服务失败时包装成502错误。
        console.error("Embedding failed:", embeddingError);
        throw new ProcessingError("The embedding service is not responding. Please try again in a moment.", 502);
      }

      batch.forEach((chunk, i) => { // 将本批chunk与对应embedding配对。
        rows.push({ // 追加一条数据库待插入对象。
          document_id: document.id,
          chunk_index: start + i,
          content: chunk.content,
          page_number: chunk.pageNumber,
          embedding: embeddings[i],
        });
      });
    }

    // 5.5 给每个 chunk 分配 topic（失败时自动退化为整份文档一个 topic）
    const { topicNames, chunkTopic } = await assignTopics( // 请求模型生成主题目录并映射每个chunk主题。
      chunks,
      document.title || document.file_name
    );

    // 5.6 embedding 和 topic 都准备好后，才删除旧数据并写入新数据

    const { error: deleteError } = await supabase // 先删除旧索引块。
      .from("document_chunks")
      .delete()
      .eq("document_id", document.id);

    if (deleteError) { // 删除失败时中止重建。
      console.error("Delete old chunks failed:", deleteError);
      throw new ProcessingError("Failed to remove old document chunks.");
    }

    // 旧 topic 一并清掉（chunks 已删除，不会有残留引用）
    const { error: deleteTopicsError } = await supabase // 删除旧主题记录。
      .from("topics")
      .delete()
      .eq("document_id", document.id);

    if (deleteTopicsError) { // 删除失败时中止。
      console.error("Delete old topics failed:", deleteTopicsError);
      throw new ProcessingError("Failed to remove old topics.");
    }

    const { data: insertedTopics, error: topicInsertError } = await supabase // 插入新的主题目录。
      .from("topics")
      .insert(
        topicNames.map((name) => ({ // 每个主题名生成一条用户/文档关联记录。
          document_id: document.id,
          user_id: user.id,
          name,
        }))
      )
      .select("id, name"); // 返回新主题ID和名称。

    if (topicInsertError || !insertedTopics) { // 写入失败或无结果时停止。
      console.error("Insert topics failed:", topicInsertError);
      throw new ProcessingError("Failed to save topics.");
    }

    const topicIdByName = new Map<string, string>( // 建立主题名称到数据库ID的Map。
      insertedTopics.map((t: { id: string; name: string }) => [t.name, t.id])
    );

    rows.forEach((row, i) => { // 按chunk序号给待插入行补充主题ID。
      row.topic_id = topicIdByName.get(topicNames[chunkTopic[i]]); // 先用主题索引取名称，再查对应ID。
    });

    for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) { // 分批写入所有chunk和embedding。
      const { error: insertError } = await supabase // 写入当前行批次。
        .from("document_chunks")
        .insert(rows.slice(start, start + INSERT_BATCH_SIZE)); // slice取得当前批次范围。

      if (insertError) { // 写入失败时抛出处理错误。
        console.error("Insert chunks failed:", insertError);
        throw new ProcessingError("Failed to save document chunks.");
      }
    }

    // 5.7 标记完成
    const { error: doneError } = await supabase // 更新文档完成状态。
      .from("documents")
      .update({ processing_status: "processed", error_message: null })
      .eq("id", document.id)
      .eq("user_id", user.id);

    if (doneError) { // 状态写回失败时抛错。
      console.error("Failed to mark processed:", doneError);
      throw new ProcessingError("Chunks were saved, but the status update failed.");
    }

    // 5.8 按主题生成摘要。文档此时已经是 processed：摘要失败或超时都不影响文档，
    //     没生成完的会在聊天里被问到“总结”时继续补。留出时间余量，避免超过 maxDuration。
    const summaryBudgetMs = Math.min(25_000, TIME_LIMIT_MS - (Date.now() - startedAt)); // 摘要预算取25秒和当前剩余时间的较小值。
    let summaryCount = 0; // 初始化已生成摘要计数。

    if (summaryBudgetMs >= 8_000) { // 只有剩余预算至少8秒才生成摘要。
      const summaries = await ensureSummaries(supabase, document.id, { reset: true, budgetMs: summaryBudgetMs });
      summaryCount = summaries.topics.filter((t) => t.summary).length;
    }

    return NextResponse.json({ // 返回处理成功的统计信息。
      success: true,
      documentId: document.id,
      fileName: document.file_name,
      pageCount: isDocx ? null : pages.length, // Word无固定页码；PDF返回页数。
      chunkCount: chunks.length,
      topicCount: topicNames.length,
      summaryCount,
    });
  } catch (error) { // 捕获解析、向量化、主题或数据库写入错误。
    console.error("Document processing failed:", error);

    const message = // 自定义处理错误给出其消息；其他异常用通用文字。
      error instanceof ProcessingError ? error.message : "Failed to process the document.";
    const status = error instanceof ProcessingError ? error.status : 500; // 自定义错误保留状态码，否则500。

    // 第一次处理就失败：这次上传没有成功，不在后端留下任何东西（文件、记录、chunks、topics 全部删除）。
    // 只有从没处理成功过的文档才会这样；曾经处理成功的文档不能因为一次失败就被删掉。
    if (document.processing_status !== "processed") { // 首次处理失败时删除未成功保存的数据。
      const discarded = await discardDocument(supabase, user.id, document); // 调共享清理流程并等待结果。

      if (discarded) { // 清理成功后返回带discarded标记的错误响应。
        return NextResponse.json({ error: message, discarded: true }, { status });
      }
      // 没删干净：落到下面标记为 failed，之后的清扫会再试
    }

    // 关键：无论哪里出错，都不要让文档永远停在 processing
    await supabase // 清理失败或旧文档重处理失败时标记为failed。
      .from("documents")
      .update({ processing_status: "failed", error_message: message })
      .eq("id", document.id)
      .eq("user_id", user.id);

    return NextResponse.json({ error: message }, { status }); // 返回错误文本和HTTP状态码。
  }
}
