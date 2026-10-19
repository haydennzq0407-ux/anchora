// 在 Next.js 请求代理层刷新 Supabase 会话，并按登录状态保护页面路由。
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasEnvVars } from "../utils";

// 每个进入 Next.js 的请求调用此函数，返回更新过认证 cookie 的响应。
export async function updateSession(request: NextRequest) {
  // 默认创建一个继续执行后续页面/路由的响应。
  let supabaseResponse = NextResponse.next({
    request,
  });

  // If the env vars are not set, skip proxy check. You can remove this
  // once you setup the project.
  // 未配置 Supabase 公共环境变量时跳过认证逻辑，允许项目初始启动。
  if (!hasEnvVars) {
    return supabaseResponse;
  }

  // With Fluid compute, don't put this client in a global environment
  // variable. Always create a new one on each request.
  // 为本次请求创建 Supabase 客户端，不复用全局用户状态。
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        // 让 Supabase Auth 从当前请求读取所有 cookie。
        getAll() {
          return request.cookies.getAll();
        },
        // Supabase 刷新 token 时，同时更新 request 和最终返回浏览器的 response。
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and
  // supabase.auth.getClaims(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  // IMPORTANT: If you remove getClaims() and you use server-side rendering
  // with the Supabase client, your users may be randomly logged out.
  // 读取已验证的 JWT claims；没有 claims 表示当前请求没有有效登录会话。
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  // 首页和 /auth 路由允许未登录访问，其余页面在未登录时转到登录页。
  if (
    request.nextUrl.pathname !== "/" &&
    !user &&
    !request.nextUrl.pathname.startsWith("/login") &&
    !request.nextUrl.pathname.startsWith("/auth")
  ) {
    // no user, potentially respond by redirecting the user to the login page
    // 克隆原 URL 保留 query 参数等信息，只替换路径。
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";
    return NextResponse.redirect(url);
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is.
  // If you're creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  // 必须返回带有 Supabase 更新后 cookies 的响应，保证浏览器和服务端会话同步。
  return supabaseResponse;
}
