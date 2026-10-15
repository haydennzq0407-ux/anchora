import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { generateEmbedding } from "@/lib/openrouter";

export async function POST(request: Request) {
  try {
    // 1. Create Supabase server client
    const supabase = await createClient();

    // 2. Check the currently logged-in user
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

    // 3. Get the search question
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

    // 4. Convert the question into an embedding
    const queryEmbedding = await generateEmbedding(query.trim());

    // 5. Search the most similar document chunks
    const { data: results, error: searchError } = await supabase.rpc(
      "match_document_chunks",
      {
        query_embedding: queryEmbedding,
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

    // 6. Return search results
    return NextResponse.json({
      success: true,
      query: query.trim(),
      resultCount: results?.length ?? 0,
      results: results ?? [],
    });
  } catch (error) {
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