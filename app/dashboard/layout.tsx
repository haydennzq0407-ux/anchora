import { Suspense } from "react";
import Logo from "@/app/components/Logo";
import Navigation from "@/app/components/Navigation";
import { logout } from "./actions";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-stone-50">
      <header className="sticky top-0 z-40 border-b border-white/70 bg-[#fffaf4]/72 shadow-[0_8px_30px_rgba(105,69,44,0.06)] backdrop-blur-2xl backdrop-saturate-150">
        <div className="mx-auto flex min-h-16 max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6 md:flex-nowrap">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 md:flex-none">
            <Logo href="/dashboard" />
            <div className="hidden md:block">
            {/* Navigation reads the current URL (usePathname). On dynamic routes such as
                /dashboard/quiz/[quizId] that is runtime data, so Next 16 with
                cacheComponents requires it to sit inside Suspense. */}
            <Suspense
              fallback={
                <div
                  aria-hidden="true"
                  className="h-8 w-56 animate-pulse rounded-lg bg-stone-100"
                />
              }
            >
              <Navigation
                ariaLabel="Dashboard navigation"
                activeStyle
                className="rounded-2xl border border-white/70 bg-white/40 p-1 shadow-sm shadow-stone-900/5 backdrop-blur-2xl backdrop-saturate-150"
                links={[
                  { href: "/dashboard", label: "Overview" },
                  { href: "/dashboard/chat", label: "Chat" },
                  { href: "/dashboard/documents", label: "Documents" },
                  { href: "/dashboard/progress", label: "Progress" },
                ]}
              />
            </Suspense>
            </div>
            <form action={logout} className="md:hidden">
              <button
                type="submit"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-stone-600 transition hover:bg-white/60 hover:text-stone-900"
              >
                Logout
              </button>
            </form>
          </div>

          <div className="ml-auto hidden items-center gap-1 md:flex">
            <form action={logout}>
              <button
                type="submit"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-stone-600 transition hover:bg-white/60 hover:text-stone-900"
              >
                Logout
              </button>
            </form>
          </div>
          <div className="order-last w-full overflow-x-auto pb-1 md:hidden">
            <Suspense fallback={<div aria-hidden="true" className="h-8 w-56 animate-pulse rounded-lg bg-stone-100" />}>
              <Navigation
                ariaLabel="Dashboard navigation"
                activeStyle
                className="w-max rounded-2xl border border-white/70 bg-white/40 p-1 shadow-sm shadow-stone-900/5 backdrop-blur-2xl backdrop-saturate-150"
                links={[
                  { href: "/dashboard", label: "Overview" },
                  { href: "/dashboard/chat", label: "Chat" },
                  { href: "/dashboard/documents", label: "Documents" },
                  { href: "/dashboard/progress", label: "Progress" },
                ]}
              />
            </Suspense>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">{children}</main>
    </div>
  );
}
