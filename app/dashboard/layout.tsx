// Dashboard 子页面共享品牌导航、主题切换、登出按钮及页面宽度。
import Logo from "@/app/components/Logo";
import ThemeToggle from "@/app/components/ThemeToggle";
import NavLinks from "./NavLinks";
import { logout } from "./actions";

// children 是 Next.js 当前路由下要显示的页面内容。
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      {/* 吸顶的半透明导航栏。 */}
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/80 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/80">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-6">
            {/* Logo 回到 dashboard 首页，NavLinks 显示当前导航项。 */}
            <Logo href="/dashboard" />
            <NavLinks />
          </div>

          {/* 右侧控制：主题切换和调用 logout Server Action 的表单。 */}
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <form action={logout}>
              <button
                type="submit"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-50"
              >
                Logout
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* 所有 dashboard 页面共用相同的最大宽度和内边距。 */}
      <main className="mx-auto max-w-5xl px-6 py-10">{children}</main>
    </div>
  );
}
