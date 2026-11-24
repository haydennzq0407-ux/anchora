// 该文件导出的函数在服务端执行，可直接作为表单的 Server Action。
"use server";

import { revalidatePath } from "next/cache"; // 导入清除Next缓存的函数。
import { redirect } from "next/navigation"; // 导入服务端重定向函数。
import { createClient } from "@/lib/supabase/server"; // 导入Supabase服务端客户端工厂。

// 退出当前用户的本地 Supabase 会话，然后回到登录页。
export async function logout() { // 导出异步Server Action；()表示没有参数。
  // 服务端客户端会读取当前请求中的认证 cookie。
  const supabase = await createClient(); // await等待创建服务端客户端。

  // 退出当前设备/浏览器的会话。
  await supabase.auth.signOut({ // 调用Supabase Auth登出。
    scope: "local", // 只退出当前设备/浏览器会话。
  }); // 等待登出完成。

  // 让根布局缓存失效，使后续页面重新读取认证状态。
  revalidatePath("/", "layout"); // 让根布局缓存失效，重新加载身份状态。

  // 退出完成后跳回登录页面。
  redirect("/auth/login"); // 导航到登录路由。
} // 结束logout函数。
