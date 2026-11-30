// 站内导航、服务端重定向、Supabase 服务端客户端及语义搜索组件。
import Link from "next/link"; // 导入站内链接组件。
import { redirect } from "next/navigation"; // 导入服务器重定向函数。
import { createClient } from "@/lib/supabase/server"; // 导入服务端Supabase客户端工厂。

import StudyOverview from "./StudyOverview"; // 导入学习进度概览组件。

// Dashboard 主内容：验证登录状态，读取个人资料，展示搜索和功能入口。
export default async function DashboardContent() { // 默认导出服务端异步组件。
  // Create the Supabase server client
  const supabase = await createClient(); // 创建并等待服务端数据库客户端。

  // Check whether the current request has a valid authenticated user
  // 从当前会话读取并验证 JWT claims。
  const { data, error } = await supabase.auth.getClaims(); // 验证当前会话JWT并解构data/error。

  // If there is no valid authentication, go back to login
  // token 无效或没有 claims 时，在服务端跳转到登录页。
  if (error || !data?.claims) { // 有错误或claims不存在时拒绝访问。
    redirect("/auth/login"); // 在服务端转到登录路由。
  }

  // Get the authenticated user's ID
  // JWT 的 sub 字段是当前 Auth 用户 ID。
  const userId = data.claims.sub; // JWT的sub字段保存用户ID。

  // Make sure the user ID exists
  // 没有用户 ID 时无法读取个人资料，也要求用户重新登录。
  if (!userId) { // 检查ID确实存在。
    redirect("/auth/login"); // 无ID时回登录页。
  }

  // Get the user's profile from the database
  // 只读取欢迎页需要展示的 username 和 full_name。
  const {
    data: profile,
    error: profileError,
  } = await supabase // 查询当前用户个人资料。
    .from("profiles")
    .select("username, full_name")
    .eq("id", userId)
    .single(); // 要求只返回一行。

  // Show an error if the profile cannot be loaded
  // 查询失败时显示错误卡片，避免继续访问不存在的 profile 字段。
  if (profileError) { // profile查询失败时渲染错误卡片。
    return ( // JSX作为错误分支的返回值。
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">{/* div错误容器；圆角、边框、浅红底色和p-6内距。 */}
        <h1 className="text-lg font-semibold text-red-900">
          Unable to load your profile
        </h1>
        <p className="mt-1 text-sm text-red-700">
          {profileError.message}
        </p>
      </div>
    );
  }

  // 有全名则优先称呼全名，否则用用户名。
  const name = profile.full_name || profile.username; // 优先全名；||在空值时回退用户名。

  return ( // 返回欢迎信息和功能入口。
    <div>{/* 仪表盘根容器。 */}
      <p className="text-sm text-neutral-500">
        @{profile.username}
      </p>
      <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight text-neutral-900">
        Hello, {name}
      </h1>
      <p className="mt-2 text-sm text-neutral-500">
        Your AI-powered adaptive study assistant
      </p>

      <StudyOverview />{/* 显示学习统计概览。 */}

      {/* Chat 是统一的资料上传与问答入口，Documents 管理已上传资料。 */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2">{/* grid网格布局；gap-4格间距；sm起两列；mt-8上边距。 */}
        <Link
          href="/dashboard/chat"
          className="group rounded-2xl border border-coral-200 bg-coral-50 p-6 transition hover:border-coral-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600"
        >{/* href为聊天路由；className设卡片样式；group允许子元素响应悬停。 */}
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">{/* flex容器；h/w高度宽度；items/justify居中；bg/text设置图标配色。 */}
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{/* svg绘制矢量图；className定尺寸；viewBox设坐标；stroke属性设线条；aria-hidden隐藏装饰图。 */}
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="M17 8l-5-5-5 5" />
              <path d="M12 3v12" />
            </svg>
          </div>
          <h2 className="mt-4 flex items-center gap-1.5 text-base font-semibold text-neutral-900">{/* h2次级标题；mt上边距；flex对齐图标文字；text/font设置文字样式。 */}
            Chat with a document
            <span className="transition group-hover:translate-x-0.5" aria-hidden="true">→</span>{/* 箭头在卡片悬停时轻微右移；aria-hidden避免读屏重复。 */}
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            Upload a PDF or Word document, then ask questions or request a quiz
          </p>
        </Link>

        <Link
          href="/dashboard/documents"
          className="group rounded-2xl border border-neutral-200 bg-white p-6 transition hover:border-neutral-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600"
        >{/* 链接到已上传文档管理页；外观类控制卡片和悬停阴影。 */}
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">{/* 图标背景盒；尺寸、居中和靛蓝色样式。 */}
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{/* SVG属性说明同上：尺寸、坐标、描边以及装饰图无障碍隐藏。 */}
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M8 13h8M8 17h5" />
            </svg>
          </div>
          <h2 className="mt-4 flex items-center gap-1.5 text-base font-semibold text-neutral-900">{/* 文档卡片标题，flex将文字与箭头横向排列。 */}
            My documents
            <span className="transition group-hover:translate-x-0.5" aria-hidden="true">→</span>{/* 装饰箭头，悬停时向右移动。 */}
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            View and manage your uploads
          </p>
        </Link>

      </div>
    </div>
  );
}
