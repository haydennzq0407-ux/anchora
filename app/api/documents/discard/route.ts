import { NextResponse } from "next/server"; // 导入JSON响应工具。

import { createClient } from "@/lib/supabase/server"; // 创建服务端数据库客户端。
import { isUuid } from "@/lib/api"; // 导入UUID格式校验函数。
import { discardDocument, sweepUnfinished } from "@/lib/documents-cleanup"; // 导入单文档删除和批量清扫函数。

/**
 * 清理没有成功的上传，不在后端留下任何东西。
 *   { documentId }  删除这一份（只能删没有处理成功的；处理成功的文档会被拒绝，避免误删）
 *   {}              清扫：删除当前用户遗留的未完成文档和孤儿文件
 * 重复调用是安全的：文档已经不存在也返回成功。
 */
export async function POST(request: Request) { // 导出清理上传残留的POST接口。
  const supabase = await createClient(); // 创建服务端Supabase客户端。

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(); // 读取用户身份和认证错误。

  if (userError || !user) { // 未登录时返回401 JSON。
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }

  const body = await request.json().catch(() => null); // 解析JSON；格式无效时设null。
  const documentId = body?.documentId; // ?.安全读取文档ID。

  // 没有 documentId：清扫
  if (documentId === undefined || documentId === null) { // 未提供ID时清扫当前用户所有过期残留。
    const swept = await sweepUnfinished(supabase, user.id); // 等待清扫结果计数。
    return NextResponse.json({ success: true, ...swept }); // 展开清理统计合并进JSON响应。
  }

  if (typeof documentId !== "string" || !isUuid(documentId)) { // ID必须为字符串且符合UUID格式。
    return NextResponse.json({ error: "A valid documentId is required." }, { status: 400 });
  }

  const { data: document, error: documentError } = await supabase // 按文档ID和用户ID查询记录。
    .from("documents")
    .select("id, storage_path, processing_status")
    .eq("id", documentId)
    .eq("user_id", user.id)
    .maybeSingle(); // 记录不存在时返回null。

  if (documentError) { // 查询失败则返回500。
    console.error("Document query failed:", documentError);
    return NextResponse.json({ error: "Unable to retrieve the document." }, { status: 500 });
  }

  // 已经不存在：目标就是“后端里没有它”，所以算成功
  if (!document) { // 目标已不存在，按幂等语义返回成功。
    return NextResponse.json({ success: true, removed: false });
  }

  if (document.processing_status === "processed") { // 防止删除已成功处理的文档。
    return NextResponse.json(
      { error: "This document was processed successfully, so it was not removed." },
      { status: 409 }
    );
  }

  const removed = await discardDocument(supabase, user.id, document); // 调用共享删除逻辑并等待布尔结果。

  if (!removed) { // 删除未完成时返回500。
    return NextResponse.json({ error: "Failed to remove the document." }, { status: 500 });
  }

  return NextResponse.json({ success: true, removed: true }); // 返回操作成功及确实已删除的标记。
}
