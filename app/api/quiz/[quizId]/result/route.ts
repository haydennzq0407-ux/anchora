import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// 某份 quiz 最近一次作答的成绩摘要。聊天助手在你做完题回来时用它显示总结。
// 还没作答过时返回 { attempted: false }。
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
      .select("id")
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

    const { data: attempt, error: attemptError } = await supabase
      .from("quiz_attempts")
      .select("id, completed_at, correct_answers, total_questions, score")
      .eq("quiz_id", quiz.id)
      .eq("user_id", user.id)
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (attemptError) {
      console.error("Attempt query failed:", attemptError);
      return fail("Unable to retrieve the result.", 500);
    }

    if (!attempt) {
      return NextResponse.json({ success: true, attempted: false });
    }

    const { data: answers, error: answersError } = await supabase
      .from("quiz_answers")
      .select("topic_name, is_correct")
      .eq("attempt_id", attempt.id)
      .eq("user_id", user.id);

    if (answersError) {
      console.error("Answers query failed:", answersError);
      return fail("Unable to retrieve the result.", 500);
    }

    // 按 topic 汇总这一次答对了几题
    const byTopic = new Map<string, { correct: number; total: number }>();

    for (const answer of (answers ?? []) as { topic_name: string | null; is_correct: boolean }[]) {
      const topic = answer.topic_name?.trim() || "Unassigned";
      const entry = byTopic.get(topic) ?? { correct: 0, total: 0 };
      entry.total += 1;
      if (answer.is_correct) entry.correct += 1;
      byTopic.set(topic, entry);
    }

    return NextResponse.json({
      success: true,
      attempted: true,
      attemptId: attempt.id,
      completedAt: attempt.completed_at,
      correctAnswers: attempt.correct_answers,
      totalQuestions: attempt.total_questions,
      scorePercent: Number(attempt.score),
      topics: [...byTopic.entries()]
        .map(([topic, v]) => ({ topic, ...v }))
        .sort((a, b) => b.total - a.total || a.topic.localeCompare(b.topic)),
    });
  } catch (error) {
    console.error("Quiz result error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
