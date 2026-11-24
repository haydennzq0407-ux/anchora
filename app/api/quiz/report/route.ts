import { NextResponse } from "next/server"; // 导入JSON响应工具。

import { createClient } from "@/lib/supabase/server"; // 导入服务端Supabase客户端。
import { fail } from "@/lib/api"; // 导入错误响应函数。
import { ReportSchema } from "@/lib/report"; // 导入报告请求校验schema。

// 学生报告"这道题有问题"。同一个人对同一道题只保留最新的一条报告。
export async function POST(request: Request) { // 导出提交题目报告的POST处理器。
  try { // 捕获数据库及请求处理错误。
    const supabase = await createClient(); // 创建服务端客户端。

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(); // 获取已登录用户。

    if (authError || !user) { // 用户身份无效时返回401。
      return fail("Please log in first.", 401);
    }

    const parsed = ReportSchema.safeParse(await request.json().catch(() => null)); // 解析请求JSON并安全校验，不合法时不抛Zod异常。

    if (!parsed.success) { // 校验失败返回400。
      return fail("Invalid report.", 400);
    }

    const { questionId, reason } = parsed.data; // 从有效数据解构题目ID和报告原因。

    // 只能报告属于自己的题目
    const { data: question, error: questionError } = await supabase // 查题目并确认它归当前用户所有。
      .from("questions")
      .select("id")
      .eq("id", questionId)
      .eq("user_id", user.id)
      .maybeSingle(); // 无匹配行时返回null。

    if (questionError) { // 查询失败时返回500。
      console.error("Question lookup failed:", questionError);
      return fail("Unable to submit the report.", 500);
    }

    if (!question) { // 题目不存在或不属于用户时返回404。
      return fail("Question not found.", 404);
    }

    const { error: reportError } = await supabase // 创建或更新该用户对该题的报告。
      .from("question_reports")
      .upsert( // upsert按冲突键决定插入或覆盖。
        { user_id: user.id, question_id: questionId, reason },
        { onConflict: "user_id,question_id" }
      );

    if (reportError) { // 写入失败时返回500。
      console.error("Insert report failed:", reportError);
      return fail("Unable to submit the report.", 500);
    }

    return NextResponse.json({ success: true }); // 返回成功标记。
  } catch (error) { // 捕获其他错误。
    console.error("Quiz report error:", error);
    return fail("An unexpected error occurred.", 500);
  }
}
