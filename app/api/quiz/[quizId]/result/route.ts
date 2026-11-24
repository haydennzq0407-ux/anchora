import { NextResponse } from "next/server"; // 导入JSON响应工具。

import { createClient } from "@/lib/supabase/server"; // 导入服务端Supabase客户端工厂。
import { fail, isUuid } from "@/lib/api"; // 导入统一错误响应和UUID校验。

// 某份 quiz 最近一次作答的成绩摘要。聊天助手在你做完题回来时用它显示总结。
// 还没作答过时返回 { attempted: false }。
export async function GET( // 导出读取测验最近成绩的GET处理器。
  _request: Request, // 未使用的请求参数以下划线开头。
  { params }: { params: Promise<{ quizId: string }> } // 动态路由参数对象。
) {
  try {
    const { quizId } = await params; // 等待路由参数并解构测验ID。

    if (!isUuid(quizId)) { // 校验ID格式。
      return fail("Invalid quiz id.", 400);
    }

    const supabase = await createClient(); // 创建服务端数据库客户端。

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(); // 读取当前用户。

    if (authError || !user) { // 未登录则拒绝。
      return fail("Please log in first.", 401);
    }

    const { data: quiz, error: quizError } = await supabase // 确认测验属于当前用户。
      .from("quizzes")
      .select("id")
      .eq("id", quizId)
      .eq("user_id", user.id)
      .maybeSingle(); // 允许返回null。

    if (quizError) { // 测验查询失败时返回500。
      console.error("Quiz query failed:", quizError);
      return fail("Unable to retrieve the quiz.", 500);
    }

    if (!quiz) { // 无此测验时返回404。
      return fail("Quiz not found.", 404);
    }

    const { data: attempt, error: attemptError } = await supabase // 查询该测验最近一次答题记录。
      .from("quiz_attempts")
      .select("id, completed_at, correct_answers, total_questions, score")
      .eq("quiz_id", quiz.id)
      .eq("user_id", user.id)
      .order("completed_at", { ascending: false }) // 最近完成时间排在最前。
      .limit(1) // 只取一条。
      .maybeSingle(); // 无作答时返回null。

    if (attemptError) { // 成绩查询失败时返回500。
      console.error("Attempt query failed:", attemptError);
      return fail("Unable to retrieve the result.", 500);
    }

    if (!attempt) { // 没有任何作答记录时返回attempted=false。
      return NextResponse.json({ success: true, attempted: false });
    }

    const { data: answers, error: answersError } = await supabase // 查询这次尝试的逐题对错和主题。
      .from("quiz_answers")
      .select("topic_name, is_correct")
      .eq("attempt_id", attempt.id)
      .eq("user_id", user.id);

    if (answersError) { // 答题明细读取失败时返回500。
      console.error("Answers query failed:", answersError);
      return fail("Unable to retrieve the result.", 500);
    }

    // 按 topic 汇总这一次答对了几题
    const byTopic = new Map<string, { correct: number; total: number }>(); // 主题名映射到正确数和总题数。

    for (const answer of (answers ?? []) as { topic_name: string | null; is_correct: boolean }[]) { // 空查询回退[]；as断言每行字段类型。
      const topic = answer.topic_name?.trim() || "Unassigned"; // 清理主题名；缺少时使用未分配标签。
      const entry = byTopic.get(topic) ?? { correct: 0, total: 0 }; // 取已有汇总或初始化计数。
      entry.total += 1; // 总题数加一。
      if (answer.is_correct) entry.correct += 1; // 正确时正确数加一。
      byTopic.set(topic, entry); // 更新Map条目。
    }

    return NextResponse.json({ // 构造成功JSON成绩响应。
      success: true,
      attempted: true,
      attemptId: attempt.id,
      completedAt: attempt.completed_at,
      correctAnswers: attempt.correct_answers,
      totalQuestions: attempt.total_questions,
      scorePercent: Number(attempt.score), // 数据库值转成JavaScript数字。
      topics: [...byTopic.entries()] // entries返回键值对；展开转换为数组。
        .map(([topic, v]) => ({ topic, ...v })) // 解构主题名和计数对象，合并为输出对象。
        .sort((a, b) => b.total - a.total || a.topic.localeCompare(b.topic)), // 按题数降序；相同按主题名排序。
    });
  } catch (error) { // 捕获未预期错误。
    console.error("Quiz result error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
