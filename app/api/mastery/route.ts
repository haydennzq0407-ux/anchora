import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { MasteryDataError, loadMastery } from "@/lib/mastery-data";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// 某份文档里每个 topic 的掌握程度：GET /api/mastery?documentId=...
// 计算逻辑在 lib/mastery-data.ts，聊天助手也用同一份。
export async function GET(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return fail("Please log in first.", 401);
    }

    const documentId = new URL(request.url).searchParams.get("documentId");

    if (!documentId || !UUID_PATTERN.test(documentId)) {
      return fail("A valid documentId is required.", 400);
    }

    // 确认文档属于当前用户
    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("id")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (documentError) {
      console.error("Document query failed:", documentError);
      return fail("Unable to retrieve the document.", 500);
    }

    if (!document) {
      return fail("Document not found.", 404);
    }

    return NextResponse.json({ success: true, ...(await loadMastery(supabase, user.id, document.id)) });
  } catch (error) {
    unstable_rethrow(error);

    if (error instanceof MasteryDataError) {
      return fail(error.message, 500);
    }

    console.error("Mastery API error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
