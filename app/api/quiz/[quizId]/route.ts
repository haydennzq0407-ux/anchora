// 创建 JSON HTTP 响应。
import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

// 动态路由参数 quizId 必须是 UUID。
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 统一生成 { success: false, error } 格式的失败响应。
function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// 读取测验用于作答；故意不选正确答案、解析和证据字段，避免交卷前泄题。
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ quizId: string }> }
) {
  try {
    // Next.js 当前版本把动态 params 定义为 Promise，因此需要 await。
    const { quizId } = await params;

    if (!UUID_PATTERN.test(quizId)) {
      return fail("Invalid quiz id.", 400);
    }

    // 创建服务端客户端并从当前会话验证用户。
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return fail("Please log in first.", 401);
    }

    // 按 quizId 和 user_id 查询，确认测验属于当前用户。
    const { data: quiz, error: quizError } = await supabase
      .from("quizzes")
      .select("id, title, document_id, created_at")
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

    // 只读取作答界面需要的列，并按题目位置排列。
    const { data: questions, error: questionsError } = await supabase
      .from("questions")
      .select("id, position, topic_name, question, options")
      .eq("quiz_id", quiz.id)
      .order("position", { ascending: true });

    if (questionsError) {
      console.error("Questions query failed:", questionsError);
      return fail("Unable to retrieve the quiz questions.", 500);
    }

    // 将测验元信息与题目列表作为 JSON 返回；空题目结果回退为空数组。
    return NextResponse.json({
      success: true,
      quiz: {
        id: quiz.id,
        title: quiz.title,
        document_id: quiz.document_id,
        created_at: quiz.created_at,
        questions: questions ?? [],
      },
    });
  } catch (error) {
    // 将细节记入服务端日志，外部只返回通用 500 消息。
    console.error("Quiz GET error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
