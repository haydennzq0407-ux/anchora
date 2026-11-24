import { NextResponse } from "next/server"; // 导入Next响应工具。

import { createClient } from "@/lib/supabase/server"; // 导入服务端数据库客户端工厂。
import { fail } from "@/lib/api"; // 导入统一错误响应函数。
import { generateEmbedding } from "@/lib/openrouter"; // 导入单条文字向量生成函数。

// 与聊天输入框的上限一致，避免超长文本白白消耗 embedding 额度
const MAX_QUERY_LENGTH = 2000; // 搜索文本长度上限。

export async function POST(request: Request) { // 导出处理POST请求的异步Route Handler。
  try { // 捕获请求处理过程中的意外错误。
    // 1. 创建客户端，用于识别用户并调用数据库向量搜索函数。
    const supabase = await createClient(); // 创建服务端Supabase客户端。

    // 2. 搜索只允许经过身份验证的用户使用。
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser(); // 读取并解构当前登录用户及错误。

    if (userError || !user) { // 未登录或身份查询失败时返回401。
      return fail("You must be logged in.", 401);
    }

    // 3. 读取请求 JSON；格式不对（空 body、非 JSON、不是对象）一律按 400 处理，而不是 500。
    const body = await request.json().catch(() => null); // 解析JSON请求体；无效JSON时设为null。
    const query = body && typeof body === "object" ? (body as { query?: unknown }).query : undefined; // 仅从对象body取query；as为类型断言。

    if (typeof query !== "string" || query.trim() === "") { // 必须是非空字符串。
      return fail("query is required.", 400);
    }

    if (query.trim().length > MAX_QUERY_LENGTH) { // 去空白后检查长度上限。
      return fail(`query must be at most ${MAX_QUERY_LENGTH} characters.`, 400);
    }

    // 4. 将问题转换成向量表示，使语义相近的文本可以按距离匹配。
    const queryEmbedding = await generateEmbedding(query.trim()); // 将清理后的查询转换为向量。

    // 5. 调用 PostgreSQL RPC，在数据库中查找相似的文档 chunks。
    const { data: results, error: searchError } = await supabase.rpc("match_document_chunks", { // 调用数据库RPC向量相似搜索。
      query_embedding: queryEmbedding,
      // 只保留相似度达到阈值的结果，最多取 5 条。
      match_threshold: 0.5,
      match_count: 5,
    });

    if (searchError) { // 数据库搜索错误时记录并返回500。
      console.error("Chunk search failed:", searchError);
      return fail("Failed to search document chunks.", 500);
    }

    // 6. 返回查询词、结果数量和匹配片段。
    return NextResponse.json({ // 创建JSON响应对象。
      success: true,
      query: query.trim(),
      resultCount: results?.length ?? 0, // 安全取结果数量；??缺失时用0。
      results: results ?? [], // 无结果时返回空数组。
    });
  } catch (error) { // 捕获embedding或未预期异常。
    // embedding 调用或其他未预料的异常：详细原因只写日志，不返回给客户端（可能包含上游服务信息）。
    console.error("Search failed:", error);
    return fail("Search failed. Please try again.", 500);
  }
}
