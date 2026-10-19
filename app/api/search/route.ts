// API 的统一 JSON 响应工具。
import { NextResponse } from "next/server";

// 服务端 Supabase 会话客户端与 OpenRouter embedding 函数。
import { createClient } from "@/lib/supabase/server";
import { generateEmbedding } from "@/lib/openrouter";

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
      return NextResponse.json(
        {
          error: "You must be logged in.",
        },
        {
          status: 401,
        }
      );
    }

    // 3. 读取请求 JSON 并提取自然语言问题。
    const body = await request.json();

    const query = body.query;

    if (!query || typeof query !== "string" || query.trim() === "") {
      return NextResponse.json(
        {
          error: "query is required.",
        },
        {
          status: 400,
        }
      );
    }

    // 4. 将问题转换成向量表示，使语义相近的文本可以按距离匹配。
    const queryEmbedding = await generateEmbedding(query.trim());

    // 5. 调用 PostgreSQL RPC，在数据库中查找相似的文档 chunks。
    const { data: results, error: searchError } = await supabase.rpc(
      "match_document_chunks",
      {
        query_embedding: queryEmbedding,
        // 只保留相似度达到阈值的结果，最多取 5 条。
        match_threshold: 0.5,
        match_count: 5,
      }
    );

    if (searchError) {
      console.error(searchError);

      return NextResponse.json(
        {
          error: "Failed to search document chunks.",
        },
        {
          status: 500,
        }
      );
    }

    // 6. 返回查询词、结果数量和匹配片段。
    return NextResponse.json({
      success: true,
      query: query.trim(),
      resultCount: results?.length ?? 0,
      results: results ?? [],
    });
  } catch (error) {
    // 捕获 embedding、JSON 解析或其他未单独处理的异常。
    console.error(error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unknown error",
      },
      {
        status: 500,
      }
    );
  }
}
