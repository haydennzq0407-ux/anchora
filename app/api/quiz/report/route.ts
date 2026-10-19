import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { ReportSchema } from "@/lib/report";

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// 学生报告"这道题有问题"。同一个人对同一道题只保留最新的一条报告。
export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return fail("Please log in first.", 401);
    }

    const parsed = ReportSchema.safeParse(await request.json().catch(() => null));

    if (!parsed.success) {
      return fail("Invalid report.", 400);
    }

    const { questionId, reason } = parsed.data;

    // 只能报告属于自己的题目
    const { data: question, error: questionError } = await supabase
      .from("questions")
      .select("id")
      .eq("id", questionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (questionError) {
      console.error("Question lookup failed:", questionError);
      return fail("Unable to submit the report.", 500);
    }

    if (!question) {
      return fail("Question not found.", 404);
    }

    const { error: reportError } = await supabase
      .from("question_reports")
      .upsert(
        { user_id: user.id, question_id: questionId, reason },
        { onConflict: "user_id,question_id" }
      );

    if (reportError) {
      console.error("Insert report failed:", reportError);
      return fail("Unable to submit the report.", 500);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Quiz report error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
