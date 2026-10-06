import { NextResponse } from "next/server";
import { generateEmbedding } from "@/lib/openrouter";

export async function GET() {
  try {
    const text =
      "Machine learning is a subset of artificial intelligence.";

    const embedding = await generateEmbedding(text);

    return NextResponse.json({
      success: true,
      dimension: embedding.length,
      firstFiveValues: embedding.slice(0, 5),
    });
  } catch (error) {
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