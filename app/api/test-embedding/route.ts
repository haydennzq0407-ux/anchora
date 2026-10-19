// 生成 JSON HTTP 响应。
import { NextResponse } from "next/server";
import { generateEmbedding } from "@/lib/openrouter";

// 简单的连通性/维度检查 endpoint：请求一个固定句子的 embedding。
export async function GET() {
  try {
    // 固定测试文本，避免调用者提交任意内容。
    const text =
      "Machine learning is a subset of artificial intelligence.";

    // 调用 OpenRouter embedding 服务获得数字向量。
    const embedding = await generateEmbedding(text);

    // 只返回向量维度和前五个值，避免输出整条可能很长的向量。
    return NextResponse.json({
      success: true,
      dimension: embedding.length,
      firstFiveValues: embedding.slice(0, 5),
    });
  } catch (error) {
    // 在服务器日志保留异常细节，方便诊断 API key 或模型配置问题。
    console.error("Embedding test failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unknown error",
      },
      { status: 500 }
    );
  }
}
