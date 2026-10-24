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
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/80 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/80">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-6">
            <Logo href="/dashboard" />
            {/* NavLinks reads the current URL (usePathname). On dynamic routes such as
                /dashboard/quiz/[quizId] that is runtime data, so Next 16 with
                cacheComponents requires it to sit inside Suspense. */}
            <Suspense
              fallback={
                <div
                  aria-hidden="true"
                  className="h-8 w-56 animate-pulse rounded-lg bg-neutral-100 dark:bg-neutral-800"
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
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-50"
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
