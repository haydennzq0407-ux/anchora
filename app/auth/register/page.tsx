// 注册过程依赖表单 state、事件处理和客户端导航，因此使用客户端组件。
"use client";

import { FormEvent, useState } from "react"; // 导入表单提交事件类型和状态Hook。
import Link from "next/link"; // 导入站内跳转组件。
import { useRouter } from "next/navigation"; // 导入客户端路由Hook。
import { createClient } from "@/lib/supabase/client"; // 导入浏览器Supabase客户端。
import Logo from "@/app/components/Logo"; // 导入品牌标志。
import Spinner from "@/app/components/Spinner"; // 导入加载动画。

// 注册页面：收集个人资料与登录凭据，调用 Supabase Auth 创建用户。
export default function RegisterPage() { // 默认导出注册页面组件。
  // Stores form input values
  const [username, setUsername] = useState(""); // 用户名受控状态。
  const [fullName, setFullName] = useState(""); // 姓名受控状态。
  const [email, setEmail] = useState(""); // 邮箱受控状态。
  const [password, setPassword] = useState(""); // 密码受控状态。

  // Stores loading and error/success messages
  const [loading, setLoading] = useState(false); // 注册请求进行状态。
  const [message, setMessage] = useState(""); // 错误或成功提示。

  // Allows us to redirect the user after registration
  const router = useRouter(); // 取得页面导航和刷新方法。

  async function handleRegister(event: FormEvent<HTMLFormElement>) { // 注册表单的异步事件处理函数。
    // Prevent the browser from refreshing the page
    // 交由 React handler 处理表单提交，避免浏览器整页刷新。
    event.preventDefault(); // 阻止浏览器刷新页面。

    setLoading(true); // 显示加载状态。
    setMessage(""); // 清除旧消息。

    // 创建浏览器端 Supabase 客户端，然后向 Supabase Auth 发送注册请求。
    const supabase = createClient(); // 创建浏览器客户端。

    // Send registration request to Supabase Auth
    const { data, error } = await supabase.auth.signUp({ // 向Auth发送注册信息并解构响应。
      email,
      password,

      // username 与 full_name 会作为 Auth 用户 metadata 一起保存。
      options: { // 注册可选配置对象。
        data: { // 保存到用户metadata的自定义字段。
          username,
          full_name: fullName,
        },
      },
    });

    // Stop loading
    setLoading(false); // 注册请求结束，关闭加载状态。

    // 注册失败时显示错误并结束处理。
    if (error) { // 有Auth错误时显示消息并结束。
      setMessage(error.message); // 写入页面提示状态。
      return; // 提前退出处理器。
    }

    // 若 Supabase 立即建立会话，说明用户可以直接登录，跳到 dashboard。
    if (data.session) { // 已自动登录时直接进入dashboard。
      router.push("/dashboard"); // 客户端跳转。
      router.refresh(); // 更新服务端认证状态。
      return; // 不显示邮箱验证提示。
    }

    // 若启用邮箱验证且尚无 session，提示用户先到邮箱确认账户。
    setMessage(
      "Registration successful. Please check your email to confirm your account."
    );
  }

  // 所有输入框共用的外观样式。
  const inputClass = // 所有输入框共用的Tailwind样式。
    "h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15";

  // 用成功提示的固定前缀区分绿色成功状态和红色错误状态。
  const isSuccess = message.startsWith("Registration successful"); // 判断提示是否以成功文案开头。

  return ( // 返回注册页面JSX。
    <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-4 py-8 sm:px-6 sm:py-12">{/* main为语义主区域；flex居中；类名设置全屏、背景和不同屏幕内距。 */}
      <Logo />{/* 显示品牌标志。 */}

      <div className="mt-8 w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Create your account
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500">
            Start studying smarter in under a minute.
          </p>
        </div>

        {/* 注册表单主体：用户名、姓名、邮箱、密码及提示消息。 */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
          <form onSubmit={handleRegister} className="space-y-4">{/* onSubmit绑定注册处理器；space-y-4设字段间距。 */}
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-sm font-medium text-neutral-700"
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
              />{/* id关联label；value/onChange受React控制；required标记必填；autoComplete提示浏览器。 */}
            </div>

            <div>
              <label
                htmlFor="fullName"
                className="mb-1.5 block text-sm font-medium text-neutral-700"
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
              />{/* fullName文本输入；受控字段；autocomplete=name。 */}
            </div>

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
                className={inputClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
              />{/* 邮箱类型输入；受控字段；placeholder为示例；required必填。 */}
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
                className={inputClass}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={6}
                required
              />{/* 密码输入；minLength限制至少6位；autocomplete提示新密码字段。 */}
            </div>

            {message && ( // 有提示文字时条件渲染状态段落。
              <p
                role={isSuccess ? "status" : "alert"}
                className={`rounded-lg border px-3 py-2 text-sm ${
                  isSuccess
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700   "
                    : "border-red-200 bg-red-50 text-red-700   "
                }`}
              >{/* role按成功或错误状态设置无障碍播报；模板字符串按isSuccess切换颜色。 */}
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >{/* type提交表单；disabled绑定loading；className设置主要按钮外观。 */}
              {loading && <Spinner />}{/* 仅加载时显示旋转图标。 */}
              {loading ? "Creating account..." : "Register"}{/* 根据loading切换按钮文字。 */}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-neutral-500">
          Already have an account?{" "}
          <Link
            href="/auth/login"
            className="font-medium text-indigo-600 underline-offset-4 hover:underline"
          >{/* href指向登录页；className设置靛蓝文字和悬停下划线。 */}
            Login{/* 登录链接文字。 */}
          </Link>
        </p>
      </div>
    </main>
  );
}
