// 在 Next.js 请求代理层刷新 Supabase 会话，并按登录状态保护页面路由。
import { createServerClient } from "@supabase/ssr"; // 导入服务端Supabase客户端创建器。
import { NextResponse, type NextRequest } from "next/server"; // 导入响应类和请求类型；type只用于类型检查。

// 每个进入 Next.js 的请求调用此函数，返回更新过认证 cookie 的响应。
export async function updateSession(request: NextRequest) { // 导出异步会话更新函数；request为Next.js请求对象。
  // 默认创建一个继续执行后续页面/路由的响应。
  let supabaseResponse = NextResponse.next({ // let允许后续替换响应对象；next表示继续路由。
    request,
  });

  // With Fluid compute, don't put this client in a global environment
  // variable. Always create a new one on each request.
  // 为本次请求创建 Supabase 客户端，不复用全局用户状态。
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!, // Supabase项目地址；!为非空断言。
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, // 公共发布密钥；!同上。
    {
      cookies: { // 配置cookie读写适配器。
        // 让 Supabase Auth 从当前请求读取所有 cookie。
        getAll() { // Supabase要求的读取cookie方法。
          return request.cookies.getAll(); // 从当前请求获取全部cookie。
        },
        // Supabase 刷新 token 时，同时更新 request 和最终返回浏览器的 response。
        setAll(cookiesToSet) { // Supabase要求的写入cookie方法；参数是待更新cookie列表。
          cookiesToSet.forEach(({ name, value }) => // 遍历并解构每个cookie名称和值。
            request.cookies.set(name, value), // 将刷新后的值写回请求。
          );
          supabaseResponse = NextResponse.next({ // 重建响应以携带更新后的请求状态。
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) => // 再逐个遍历cookie并解构选项。
            supabaseResponse.cookies.set(name, value, options), // 将cookie写入将返回浏览器的响应。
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
  const { data } = await supabase.auth.getClaims(); // 请求已验证的JWT声明；await等待响应。
  const user = data?.claims; // ?.安全读取claims；无data时结果为undefined。

  // 已登录用户访问登录或注册页面时，直接进入 dashboard。
  if (user && request.nextUrl.pathname.startsWith("/auth")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    const redirectResponse = NextResponse.redirect(url);
    // 保留 Supabase 在本次请求中刷新过的认证 cookie。
    supabaseResponse.cookies.getAll().forEach((cookie) =>
      redirectResponse.cookies.set(cookie),
    );
    return redirectResponse;
  }

  // 首页和 /auth 路由允许未登录访问，其余页面在未登录时转到登录页。
  if (
    request.nextUrl.pathname !== "/" && // 不是公开首页。
    !user && // 且没有已验证用户。
    !request.nextUrl.pathname.startsWith("/auth")
  ) {
    // no user, potentially respond by redirecting the user to the login page
    // 克隆原 URL 保留 query 参数等信息，只替换路径。
    const url = request.nextUrl.clone(); // 克隆请求URL，保留原有查询参数。
    url.pathname = "/auth/login"; // 修改路径为登录页面。
    return NextResponse.redirect(url); // 返回重定向响应。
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
  return supabaseResponse; // 返回附带Supabase更新cookie的响应。
} // 结束会话更新函数。
