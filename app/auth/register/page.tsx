// 注册过程依赖表单 state、事件处理和客户端导航，因此使用客户端组件。
"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Logo from "@/app/components/Logo";
import Spinner from "@/app/components/Spinner";
import ThemeToggle from "@/app/components/ThemeToggle";

// 注册页面：收集个人资料与登录凭据，调用 Supabase Auth 创建用户。
export default function RegisterPage() {
  // Stores form input values
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Stores loading and error/success messages
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  // Allows us to redirect the user after registration
  const router = useRouter();

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    // Prevent the browser from refreshing the page
    // 交由 React handler 处理表单提交，避免浏览器整页刷新。
    event.preventDefault();

    setLoading(true);
    setMessage("");

    // 创建浏览器端 Supabase 客户端，然后向 Supabase Auth 发送注册请求。
    const supabase = createClient();

    // Send registration request to Supabase Auth
    const { data, error } = await supabase.auth.signUp({
      email,
      password,

      // username 与 full_name 会作为 Auth 用户 metadata 一起保存。
      options: {
        data: {
          username,
          full_name: fullName,
        },
      },
    });

    // Stop loading
    setLoading(false);

    // 注册失败时显示错误并结束处理。
    if (error) {
      setMessage(error.message);
      return;
    }

    // 若 Supabase 立即建立会话，说明用户可以直接登录，跳到 dashboard。
    if (data.session) {
      router.push("/dashboard");
      router.refresh();
      return;
    }

    // 若启用邮箱验证且尚无 session，提示用户先到邮箱确认账户。
    setMessage(
      "Registration successful. Please check your email to confirm your account."
    );
  }

  // 所有输入框共用的外观样式。
  const inputClass =
    "h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-50 dark:focus:border-indigo-400 dark:focus:ring-indigo-400/20";

  // 用成功提示的固定前缀区分绿色成功状态和红色错误状态。
  const isSuccess = message.startsWith("Registration successful");

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-6 py-12 dark:bg-neutral-950">
      {/* 页面顶部的主题开关。 */}
      <div className="fixed right-4 top-4">
        <ThemeToggle />
      </div>

      <Logo />

      <div className="mt-8 w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
            Create your account
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
            Start studying smarter in under a minute.
          </p>
        </div>

        {/* 注册表单主体：用户名、姓名、邮箱、密码及提示消息。 */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/50">
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-sm font-medium text-neutral-700 dark:text-neutral-300"
              >
                Username
              </label>
              <input
                id="username"
                type="text"
                className={inputClass}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                required
              />
            </div>

            <div>
              <label
                htmlFor="fullName"
                className="mb-1.5 block text-sm font-medium text-neutral-700 dark:text-neutral-300"
              >
                Full Name
              </label>
              <input
                id="fullName"
                type="text"
                className={inputClass}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                autoComplete="name"
                required
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-neutral-700 dark:text-neutral-300"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                className={inputClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-neutral-700 dark:text-neutral-300"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                className={inputClass}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={6}
                required
              />
            </div>

            {message && (
              <p
                role={isSuccess ? "status" : "alert"}
                className={`rounded-lg border px-3 py-2 text-sm ${
                  isSuccess
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                }`}
              >
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400"
            >
              {loading && <Spinner />}
              {loading ? "Creating account..." : "Register"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
          Already have an account?{" "}
          <Link
            href="/auth/login"
            className="font-medium text-indigo-600 underline-offset-4 hover:underline dark:text-indigo-400"
          >
            Login
          </Link>
        </p>
      </div>
    </main>
  );
}
