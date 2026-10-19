// 创建能在 Next.js 服务端组件/API 中维护认证 cookie 的 Supabase 客户端。
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Especially important if using Fluid compute: Don't put this client in a
 * global variable. Always create a new client within each function when using
 * it.
 */
// 每个请求单独建客户端，避免不同用户的服务端请求共享状态。
export async function createClient() {
  // 读取当前 Next.js 请求的 cookie store，用于 Supabase Auth 识别会话。
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        // 让 Supabase 读取请求携带的所有认证 cookie。
        getAll() {
          return cookieStore.getAll();
        },
        // Supabase 刷新会话时尝试将新 cookie 写回响应。
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have proxy refreshing
            // user sessions.
          }
        },
      },
    },
  );
}
