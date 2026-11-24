import { NextResponse } from "next/server"; // 导入JSON响应类。

import { createClient } from "@/lib/supabase/server"; // 创建服务端Supabase客户端。
import { fail, isUuid } from "@/lib/api"; // 导入错误响应和UUID检查。

// 读取一份 quiz 用于作答。注意：只选需要的列，不返回正确答案、解析和引用原文。
export async function GET( // 导出读取测验数据的GET处理器。
  _request: Request, // 未使用的请求对象用下划线前缀标示。
  { params }: { params: Promise<{ quizId: string }> } // Next动态路由参数Promise。
) {
  try {
    const { quizId } = await params; // 等待并解构URL中的测验ID。

    if (!isUuid(quizId)) { // UUID格式不正确时返回400。
      return fail("Invalid quiz id.", 400);
    }

    const supabase = await createClient(); // 创建数据库客户端。

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(); // 读取认证用户及认证错误。

    if (authError || !user) { // 未认证时拒绝读取。
      return fail("Please log in first.", 401);
    }

    const { data: quiz, error: quizError } = await supabase // 查询测验元数据并按用户范围保护。
      .from("quizzes")
      .select("id, title, document_id, requested_count, created_at")
      .eq("id", quizId)
      .eq("user_id", user.id)
      .maybeSingle(); // 返回单行或null。

    if (quizError) { // 查询失败时返回服务器错误。
      console.error("Quiz query failed:", quizError);
      return fail("Unable to retrieve the quiz.", 500);
    }

    if (!quiz) { // 找不到当前用户拥有的测验时返回404。
      return fail("Quiz not found.", 404);
    }

    const { data: questions, error: questionsError } = await supabase // 查询测验题目，但只读取作答时允许查看的字段。
      .from("questions")
      .select("id, position, topic_name, question, options")
      .eq("quiz_id", quiz.id)
      .order("position", { ascending: true }); // 按题目位置升序返回。

    if (questionsError) { // 题目查询失败时返回500。
      console.error("Questions query failed:", questionsError);
      return fail("Unable to retrieve the quiz questions.", 500);
    }

    return NextResponse.json({ // 将测验和题目封装为JSON响应。
      success: true,
      quiz: {
        id: quiz.id,
        title: quiz.title,
        document_id: quiz.document_id,
        requested_count: quiz.requested_count,
        created_at: quiz.created_at,
        questions: questions ?? [], // 查询值为空时用空数组。
      },
    });
  } catch (error) { // 捕获未预期的处理错误。
    console.error("Quiz GET error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
