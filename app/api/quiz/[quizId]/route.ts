import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// 读取一份 quiz 用于作答。注意：只选需要的列，不返回正确答案、解析和引用原文。
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ quizId: string }> }
) {
  try {
    const { quizId } = await params;

    if (!UUID_PATTERN.test(quizId)) {
      return fail("Invalid quiz id.", 400);
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return fail("Please log in first.", 401);
    }

    const { data: quiz, error: quizError } = await supabase
      .from("quizzes")
      .select("id, title, document_id, requested_count, created_at")
      .eq("id", quizId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (quizError) {
      console.error("Quiz query failed:", quizError);
      return fail("Unable to retrieve the quiz.", 500);
    }

    if (!quiz) {
      return fail("Quiz not found.", 404);
    }

    const { data: questions, error: questionsError } = await supabase
      .from("questions")
      .select("id, position, topic_name, question, options")
      .eq("quiz_id", quiz.id)
      .order("position", { ascending: true });

    if (questionsError) {
      console.error("Questions query failed:", questionsError);
      return fail("Unable to retrieve the quiz questions.", 500);
    }

    return NextResponse.json({
      success: true,
      quiz: {
        id: quiz.id,
        title: quiz.title,
        document_id: quiz.document_id,
        requested_count: quiz.requested_count,
        created_at: quiz.created_at,
        questions: questions ?? [],
      },
    });
  } catch (error) {
    console.error("Quiz GET error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
