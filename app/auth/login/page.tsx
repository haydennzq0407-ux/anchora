// 登录表单需要浏览器输入状态和提交事件，因此是客户端组件。
"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Logo from "@/app/components/Logo";
import Spinner from "@/app/components/Spinner";

// 登录页面：收集邮箱和密码，调用 Supabase Auth，并在成功后进入 dashboard。
export default function LoginPage() {
  // Stores login form values
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Stores UI state
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  // Used for page navigation
  const router = useRouter();

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    // 阻止表单默认整页刷新，由 React handler 完成登录。
    event.preventDefault();

    setLoading(true);
    setMessage("");

    // 创建浏览器端 Supabase 客户端，并提交邮箱/密码凭据。
    const supabase = createClient();

    // Try to sign in with email and password
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    // 失败时显示 Supabase 返回的错误，不再执行跳转。
    if (error) {
      setMessage(error.message);
      return;
    }

    // 登录成功后跳转，并刷新服务端组件，使其读取到更新后的会话 cookie。
    router.push("/dashboard");
    router.refresh();
  }

  // 输入框复用的一组 Tailwind 样式，包含焦点态。
  const inputClass =
    "h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-4 py-8 sm:px-6 sm:py-12">
      <Logo />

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
          <form onSubmit={handleLogin} className="space-y-4">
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
              />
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
              />
            </div>

            {message && (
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
            >
              {loading && <Spinner />}
              {loading ? "Logging in..." : "Login"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-neutral-500">
          Don&apos;t have an account?{" "}
          <Link
            href="/auth/register"
            className="font-medium text-indigo-600 underline-offset-4 hover:underline"
          >
            Register
          </Link>
        </p>
      </div>
    </main>
  );
}
