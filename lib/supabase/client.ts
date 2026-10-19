// Supabase SSR SDK 提供能正确同步浏览器会话 cookie 的客户端工厂。
import { createBrowserClient } from "@supabase/ssr";

// 创建客户端组件使用的 Supabase 浏览器客户端。
export function createClient() {
  return createBrowserClient(
    // NEXT_PUBLIC 前缀表示此配置允许在浏览器端读取；! 是 TypeScript 非空断言。
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
