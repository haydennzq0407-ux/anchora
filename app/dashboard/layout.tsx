import { Suspense } from "react";
import Logo from "@/app/components/Logo";
import ThemeToggle from "@/app/components/ThemeToggle";
import NavLinks from "./NavLinks";
import { logout } from "./actions";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950">
      <header className="sticky top-0 z-40 border-b border-white/70 bg-[#fffaf4]/72 shadow-[0_8px_30px_rgba(105,69,44,0.06)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/10 dark:bg-stone-950/65 dark:shadow-black/20">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-6">
            <Logo href="/dashboard" />
            {/* NavLinks reads the current URL (usePathname). On dynamic routes such as
                /dashboard/quiz/[quizId] that is runtime data, so Next 16 with
                cacheComponents requires it to sit inside Suspense. */}
            <Suspense
              fallback={
                <div
                  aria-hidden="true"
                  className="h-8 w-56 animate-pulse rounded-lg bg-stone-100 dark:bg-stone-800"
                />
              }
            >
              <NavLinks />
            </Suspense>
          </div>

          <div className="flex items-center gap-1">
            <ThemeToggle />
            <form action={logout}>
              <button
                type="submit"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-stone-600 transition hover:bg-white/60 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-white/10 dark:hover:text-stone-50"
              >
                Logout
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">{children}</main>
    </div>
  );
}
