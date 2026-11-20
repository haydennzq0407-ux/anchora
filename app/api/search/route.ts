import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { fail } from "@/lib/api";
import { generateEmbedding } from "@/lib/openrouter";

// 与聊天输入框的上限一致，避免超长文本白白消耗 embedding 额度
const MAX_QUERY_LENGTH = 2000;

export async function POST(request: Request) {
  try {
    // 1. 创建客户端，用于识别用户并调用数据库向量搜索函数。
    const supabase = await createClient();

    // 2. 搜索只允许经过身份验证的用户使用。
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return fail("You must be logged in.", 401);
    }

    // 3. 读取请求 JSON；格式不对（空 body、非 JSON、不是对象）一律按 400 处理，而不是 500。
    const body = await request.json().catch(() => null);
    const query = body && typeof body === "object" ? (body as { query?: unknown }).query : undefined;

    if (typeof query !== "string" || query.trim() === "") {
      return fail("query is required.", 400);
    }

    if (query.trim().length > MAX_QUERY_LENGTH) {
      return fail(`query must be at most ${MAX_QUERY_LENGTH} characters.`, 400);
    }

    // 4. 将问题转换成向量表示，使语义相近的文本可以按距离匹配。
    const queryEmbedding = await generateEmbedding(query.trim());

    // 5. 调用 PostgreSQL RPC，在数据库中查找相似的文档 chunks。
    const { data: results, error: searchError } = await supabase.rpc("match_document_chunks", {
      query_embedding: queryEmbedding,
      // 只保留相似度达到阈值的结果，最多取 5 条。
      match_threshold: 0.5,
      match_count: 5,
    });

    if (searchError) {
      console.error("Chunk search failed:", searchError);
      return fail("Failed to search document chunks.", 500);
    }

    // 6. 返回查询词、结果数量和匹配片段。
    return NextResponse.json({
      success: true,
      query: query.trim(),
      resultCount: results?.length ?? 0,
      results: results ?? [],
    });
  } catch (error) {
    // embedding 调用或其他未预料的异常：详细原因只写日志，不返回给客户端（可能包含上游服务信息）。
    console.error("Search failed:", error);
    return fail("Search failed. Please try again.", 500);
  }
}
