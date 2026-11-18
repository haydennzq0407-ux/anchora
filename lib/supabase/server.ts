// 创建能在 Next.js 服务端组件/API 中维护认证 cookie 的 Supabase 客户端。
import { createServerClient } from "@supabase/ssr"; // 导入服务器端客户端工厂。
import { cookies } from "next/headers"; // 导入读取Next.js请求cookie的方法。

/**
 * Especially important if using Fluid compute: Don't put this client in a
 * global variable. Always create a new client within each function when using
 * it.
 */
// 每个请求单独建客户端，避免不同用户的服务端请求共享状态。
export async function createClient() { // async表示函数会等待异步操作；导出供服务端模块使用。
  // 读取当前 Next.js 请求的 cookie store，用于 Supabase Auth 识别会话。
  const cookieStore = await cookies(); // await等待cookie存储对象；const保存本次请求的cookie。

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!, // Supabase网址；!是非空断言。
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, // 发布密钥；!同上。
    { // 第三个参数是配置对象。
      cookies: { // cookies属性提供读取和写入cookie的适配方法。
        // 让 Supabase 读取请求携带的所有认证 cookie。
        getAll() { // Supabase调用此方法读取全部cookie。
          return cookieStore.getAll(); // 点号访问cookieStore的getAll方法并返回结果。
        },
        // Supabase 刷新会话时尝试将新 cookie 写回响应。
        setAll(cookiesToSet) { // 参数是待写入cookie数组；setAll是配置接口要求的方法名。
          try { // 尝试写入；若当前渲染环境禁止写cookie，则进入catch。
            cookiesToSet.forEach(({ name, value, options }) => // forEach逐项执行；解构取出名称、值、选项。
              cookieStore.set(name, value, options), // 写入一个cookie；逗号分隔函数参数。
            );
          } catch { // 捕获写入失败；此处不抛出错误。
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have proxy refreshing
            // user sessions.
          }
        },
      },
    },
  );
} // 结束函数。
