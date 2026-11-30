"use client"; // 需要读取当前路径来高亮导航，所以是客户端组件。

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, FileText, Home, LogOut, MessageSquare } from "lucide-react";
import Logo from "@/app/components/Logo";
import { logout } from "./actions"; // 服务端退出登录动作，直接作为 form action。

// 桌面端左侧导航（md 以上显示）。手机端仍使用 layout 里原有的顶部导航。
const items = [
  { href: "/dashboard", label: "Overview", icon: Home },
  { href: "/dashboard/chat", label: "Chat", icon: MessageSquare },
  { href: "/dashboard/documents", label: "Documents", icon: FileText },
  { href: "/dashboard/progress", label: "Progress", icon: BarChart3 },
];

export default function Sidebar() {
  const pathname = usePathname();

  // 答题页是专注模式：不显示侧边栏。
  if (pathname.startsWith("/dashboard/quiz/")) return null;

  // 聊天页收成纯图标，把空间留给对话区。
  const collapsed = pathname.startsWith("/dashboard/chat");

  return (
    <aside
      className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-neutral-200 bg-neutral-100 py-6 md:flex ${
        collapsed ? "w-[72px] items-center px-3" : "w-60 px-4"
      }`}
    >
      <div className={collapsed ? "pb-5" : "px-3 pb-5"}>
        <Logo href="/dashboard" compact={collapsed} />
      </div>

      <nav aria-label="Dashboard navigation" className="flex flex-col gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          // Overview 只在完全相同的路径高亮；其余按前缀匹配。
          const active = href === "/dashboard" ? pathname === href : pathname.startsWith(href);

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              title={collapsed ? label : undefined}
              className={`group relative flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 ${
                collapsed ? "w-12 justify-center" : "px-3"
              } ${
                active
                  ? "bg-white text-neutral-900 shadow-sm"
                  : "text-neutral-600 hover:bg-neutral-200/70 hover:text-neutral-900"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {/* 收起时文字仅供读屏，悬停或聚焦时在右侧显示成小标签。 */}
              <span
                className={
                  collapsed
                    ? "sr-only group-hover:not-sr-only group-hover:absolute group-hover:left-14 group-hover:z-50 group-hover:whitespace-nowrap group-hover:rounded-md group-hover:bg-neutral-900 group-hover:px-2.5 group-hover:py-1 group-hover:text-xs group-hover:text-white group-focus-visible:not-sr-only group-focus-visible:absolute group-focus-visible:left-14 group-focus-visible:z-50 group-focus-visible:whitespace-nowrap group-focus-visible:rounded-md group-focus-visible:bg-neutral-900 group-focus-visible:px-2.5 group-focus-visible:py-1 group-focus-visible:text-xs group-focus-visible:text-white"
                    : undefined
                }
              >
                {label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* 底部退出登录。 */}
      <form action={logout} className="mt-auto w-full border-t border-neutral-200 pt-3">
        <button
          type="submit"
          title={collapsed ? "Logout" : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-200/70 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-600 ${
            collapsed ? "mx-auto w-12 justify-center" : "w-full px-3"
          }`}
        >
          <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className={collapsed ? "sr-only" : undefined}>Logout</span>
        </button>
      </form>
    </aside>
  );
}
