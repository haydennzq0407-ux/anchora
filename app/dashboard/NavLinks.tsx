"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/documents", label: "Documents" },
  { href: "/dashboard/chat", label: "Chat" },
  { href: "/dashboard/progress", label: "Progress" },
];

export default function NavLinks() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Dashboard navigation"
      className="flex items-center gap-1 rounded-xl border border-white/70 bg-white/45 p-1 shadow-sm shadow-neutral-900/5 backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:bg-neutral-900/40 dark:shadow-black/20"
    >
      {links.map((link) => {
        const active = pathname === link.href;

        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 ${
              active
                ? "bg-white/80 text-indigo-700 shadow-sm shadow-neutral-900/5 ring-1 ring-black/5 dark:bg-white/10 dark:text-indigo-300 dark:ring-white/10"
                : "text-neutral-600 hover:bg-white/50 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-white/5 dark:hover:text-white"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
