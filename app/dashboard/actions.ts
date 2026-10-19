// 该文件导出的函数在服务端执行，可直接作为表单的 Server Action。
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// 退出当前用户的本地 Supabase 会话，然后回到登录页。
export async function logout() {
  // 服务端客户端会读取当前请求中的认证 cookie。
  const supabase = await createClient();

  // 退出当前设备/浏览器的会话。
  await supabase.auth.signOut({
    scope: "local",
  });

  // 让根布局缓存失效，使后续页面重新读取认证状态。
  revalidatePath("/", "layout");

  // 退出完成后跳回登录页面。
  redirect("/auth/login");
}
