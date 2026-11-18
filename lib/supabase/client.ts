// Supabase SSR SDK 提供能正确同步浏览器会话 cookie 的客户端工厂。
import { createBrowserClient } from "@supabase/ssr"; // 导入创建浏览器端Supabase客户端的函数。

// 创建客户端组件使用的 Supabase 浏览器客户端。
export function createClient() { // export供其他模块调用；createClient是工厂函数；()表示无参数。
  return createBrowserClient(
    // NEXT_PUBLIC 前缀表示此配置允许在浏览器端读取；! 是 TypeScript 非空断言。
    process.env.NEXT_PUBLIC_SUPABASE_URL!, // 环境变量访问；!是TypeScript非空断言，表示此值应存在。
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, // 公共发布密钥；!同上。
  );
} // 结束函数。
