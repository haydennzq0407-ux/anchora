// 站内导航、服务端重定向、Supabase 服务端客户端及语义搜索组件。
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SemanticSearch from "./SemanticSearch";

// Dashboard 主内容：验证登录状态，读取个人资料，展示搜索和功能入口。
export default async function DashboardContent() {
  // Create the Supabase server client
  const supabase = await createClient();

  // Check whether the current request has a valid authenticated user
  // 从当前会话读取并验证 JWT claims。
  const { data, error } = await supabase.auth.getClaims();

  // If there is no valid authentication, go back to login
  // token 无效或没有 claims 时，在服务端跳转到登录页。
  if (error || !data?.claims) {
    redirect("/auth/login");
  }

  // Get the authenticated user's ID
  // JWT 的 sub 字段是当前 Auth 用户 ID。
  const userId = data.claims.sub;

  // Make sure the user ID exists
  // 没有用户 ID 时无法读取个人资料，也要求用户重新登录。
  if (!userId) {
    redirect("/auth/login");
  }

  // Get the user's profile from the database
  // 只读取欢迎页需要展示的 username 和 full_name。
  const {
    data: profile,
    error: profileError,
  } = await supabase
    .from("profiles")
    .select("username, full_name")
    .eq("id", userId)
    .single();

  // Show an error if the profile cannot be loaded
  // 查询失败时显示错误卡片，避免继续访问不存在的 profile 字段。
  if (profileError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 dark:border-red-900/50 dark:bg-red-950/40">
        <h1 className="text-lg font-semibold text-red-900 dark:text-red-200">
          Unable to load your profile
        </h1>
        <p className="mt-1 text-sm text-red-700 dark:text-red-300">
          {profileError.message}
        </p>
      </div>
    );
  }

  // 有全名则优先称呼全名，否则用用户名。
  const name = profile.full_name || profile.username;

  return (
    <div>
      <p className="text-sm text-neutral-500 dark:text-neutral-400">
        @{profile.username}
      </p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
        Hello, {name}
      </h1>
      <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
        Your AI-powered adaptive study assistant.
      </p>

      {/* 可在已处理文档的片段中进行语义搜索。 */}
      <SemanticSearch />

      {/* 上传与文档管理是可用入口；测验和问答卡片目前标为 Coming soon。 */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Link
          href="/dashboard/upload"
          className="group rounded-2xl border border-neutral-200 bg-white p-6 transition hover:border-neutral-300 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white dark:bg-indigo-500 dark:text-white">
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="M17 8l-5-5-5 5" />
              <path d="M12 3v12" />
            </svg>
          </div>
          <h2 className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-neutral-900 dark:text-neutral-50">
            Upload a document
            <span className="transition group-hover:translate-x-0.5" aria-hidden="true">→</span>
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Add a new PDF or Word document to your study library.
          </p>
        </Link>

        <Link
          href="/dashboard/documents"
          className="group rounded-2xl border border-neutral-200 bg-white p-6 transition hover:border-neutral-300 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M8 13h8M8 17h5" />
            </svg>
          </div>
          <h2 className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-neutral-900 dark:text-neutral-50">
            My documents
            <span className="transition group-hover:translate-x-0.5" aria-hidden="true">→</span>
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            View, process and manage your uploads.
          </p>
        </Link>

        {[
          { title: "Quizzes", text: "Practice questions from your materials." },
          { title: "Ask questions", text: "Chat with your study documents." },
        ].map((item) => (
          <div
            key={item.title}
            className="rounded-2xl border border-dashed border-neutral-200 p-6 dark:border-neutral-800"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-neutral-400 dark:text-neutral-500">
                {item.title}
              </h2>
              <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                Coming soon
              </span>
            </div>
            <p className="mt-1 text-sm text-neutral-400 dark:text-neutral-500">
              {item.text}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
