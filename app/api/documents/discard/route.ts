import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { discardDocument, sweepUnfinished } from "@/lib/documents-cleanup";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 清理没有成功的上传，不在后端留下任何东西。
 *   { documentId }  删除这一份（只能删没有处理成功的；处理成功的文档会被拒绝，避免误删）
 *   {}              清扫：删除当前用户遗留的未完成文档和孤儿文件
 * 重复调用是安全的：文档已经不存在也返回成功。
 */
export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const documentId = body?.documentId;

  // 没有 documentId：清扫
  if (documentId === undefined || documentId === null) {
    const swept = await sweepUnfinished(supabase, user.id);
    return NextResponse.json({ success: true, ...swept });
  }

  if (typeof documentId !== "string" || !UUID_PATTERN.test(documentId)) {
    return NextResponse.json({ error: "A valid documentId is required." }, { status: 400 });
  }

  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("id, storage_path, processing_status")
    .eq("id", documentId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (documentError) {
    console.error("Document query failed:", documentError);
    return NextResponse.json({ error: "Unable to retrieve the document." }, { status: 500 });
  }

  // 已经不存在：目标就是“后端里没有它”，所以算成功
  if (!document) {
    return NextResponse.json({ success: true, removed: false });
  }

  if (document.processing_status === "processed") {
    return NextResponse.json(
      { error: "This document was processed successfully, so it was not removed." },
      { status: 409 }
    );
  }

  const removed = await discardDocument(supabase, user.id, document);

  if (!removed) {
    return NextResponse.json({ error: "Failed to remove the document." }, { status: 500 });
  }

  return NextResponse.json({ success: true, removed: true });
}
