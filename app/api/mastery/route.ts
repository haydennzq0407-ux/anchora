import { NextResponse } from "next/server"; // 导入JSON响应工具。
import { unstable_rethrow } from "next/navigation"; // 重新抛出Next内部控制流异常。

import { createClient } from "@/lib/supabase/server"; // 导入Supabase服务端客户端。
import { fail, isUuid } from "@/lib/api"; // 导入失败响应和UUID校验函数。
import { MasteryDataError, loadMastery } from "@/lib/mastery-data"; // 导入掌握度查询错误类和加载函数。

// 某份文档里每个 topic 的掌握程度：GET /api/mastery?documentId=...
// 计算逻辑在 lib/mastery-data.ts，聊天助手也用同一份。
export async function GET(request: Request) { // 导出处理GET请求的异步函数。
  try { // 捕获接口处理异常。
    const supabase = await createClient(); // 创建服务端数据库客户端。

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(); // 读取用户会话并取得错误字段。

    if (authError || !user) { // 未登录时返回401。
      return fail("Please log in first.", 401);
    }

    const documentId = new URL(request.url).searchParams.get("documentId"); // 解析请求URL并读取documentId查询参数。

    if (!documentId || !isUuid(documentId)) { // 缺少ID或不是UUID格式时返回400。
      return fail("A valid documentId is required.", 400);
    }

    // 确认文档属于当前用户
    const { data: document, error: documentError } = await supabase // 查询文档并确认所属用户。
      .from("documents")
      .select("id")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .maybeSingle(); // 允许查不到记录，返回null。

    if (documentError) { // 数据库查询异常返回500。
      console.error("Document query failed:", documentError);
      return fail("Unable to retrieve the document.", 500);
    }

    if (!document) { // 没有该用户的文档时返回404。
      return fail("Document not found.", 404);
    }

    return NextResponse.json({ success: true, ...(await loadMastery(supabase, user.id, document.id)) }); // await统计并展开字段到成功JSON响应。
  } catch (error) { // 捕获剩余错误。
    unstable_rethrow(error); // 让Next框架接管重定向等内部控制流异常。

    if (error instanceof MasteryDataError) {
      return fail(error.message, 500);
    }

    console.error("Mastery API error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
