// 登录表单需要浏览器输入状态和提交事件，因此是客户端组件。
"use client";

import { FormEvent, useState } from "react"; // 导入表单事件类型和React状态Hook。
import Link from "next/link"; // 导入站内链接组件。
import { useRouter } from "next/navigation"; // 导入客户端导航Hook。
import { createClient } from "@/lib/supabase/client"; // 导入浏览器端Supabase客户端工厂。
import Logo from "@/app/components/Logo"; // 导入品牌标志组件。
import Spinner from "@/app/components/Spinner"; // 导入加载动画组件。

// 登录页面：收集邮箱和密码，调用 Supabase Auth，并在成功后进入 dashboard。
export default function LoginPage() { // 默认导出登录页面客户端组件。
  // Stores login form values
  const [email, setEmail] = useState(""); // 邮箱输入状态及更新函数。
  const [password, setPassword] = useState(""); // 密码输入状态。

  // Stores UI state
  const [loading, setLoading] = useState(false); // 登录请求是否进行中。
  const [message, setMessage] = useState(""); // 错误或状态提示文字。

  // Used for page navigation
  const router = useRouter(); // 取得push和refresh导航方法。

  async function handleLogin(event: FormEvent<HTMLFormElement>) { // 表单提交异步处理器；泛型表示HTML form事件。
    // 阻止表单默认整页刷新，由 React handler 完成登录。
    event.preventDefault(); // 阻止浏览器原生刷新提交。

    setLoading(true); // 显示正在登录状态。
    setMessage(""); // 清空旧提示。

    // 创建浏览器端 Supabase 客户端，并提交邮箱/密码凭据。
    const supabase = createClient(); // 创建浏览器Supabase客户端。

    // Try to sign in with email and password
    const { error } = await supabase.auth.signInWithPassword({ // 请求邮箱密码登录并解构错误字段。
      email,
      password,
    });

    setLoading(false); // 请求结束，停止加载状态。

    // 失败时显示 Supabase 返回的错误，不再执行跳转。
    if (error) { // 登录失败时显示服务端错误。
      setMessage(error.message); // 保存错误消息供页面展示。
      return; // 不执行成功跳转。
    }

    // 登录成功后跳转，并刷新服务端组件，使其读取到更新后的会话 cookie。
    router.push("/dashboard"); // 客户端导航到dashboard。
    router.refresh(); // 重新读取服务端组件和认证cookie状态。
  }

  // 输入框复用的一组 Tailwind 样式，包含焦点态。
  const inputClass = // 所有输入框共用的Tailwind类名字符串。
    "h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15";

  return ( // 渲染登录表单页面。
    <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-4 py-8 sm:px-6 sm:py-12">{/* main语义主区域；flex居中；min-h-screen全屏高；背景和响应式内距由类名设置。 */}
      <Logo />{/* 显示品牌组件。 */}

      <div className="mt-8 w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Welcome back
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500">
            Login to continue studying.
          </p>
        </div>

        {/* 登录表单主体：邮箱、密码、错误消息和提交按钮。 */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
        <form onSubmit={handleLogin} className="space-y-4">{/* 提交时调用handleLogin；space-y-4设置子项纵向间距。 */}
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-neutral-700"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className={inputClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />{/* id关联label；type=email启用邮箱输入；value/onChange构成受控输入；required为必填。 */}
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-neutral-700"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                className={inputClass}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />{/* type=password隐藏输入；autoComplete提示浏览器密码管理；其余为受控必填字段。 */}
            </div>

            {message && ( // message非空时显示错误提示。
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >{/* type=submit提交表单；disabled绑定加载状态；className控制宽度颜色和禁用样式。 */}
              {loading && <Spinner />}{/* 加载时条件显示Spinner。 */}
              {loading ? "Logging in..." : "Login"}{/* 三元表达式切换按钮文字。 */}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-neutral-500">
          Don&apos;t have an account?{" "}
          <Link
            href="/auth/register"
            className="font-medium text-indigo-600 underline-offset-4 hover:underline"
          >{/* href指向注册页；className设置链接颜色和悬停下划线。 */}
            Register{/* 注册导航文字。 */}
          </Link>
        </p>
      </div>
    </main>
  );
}
