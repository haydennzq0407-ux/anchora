"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/chat", label: "Chat" },
  { href: "/dashboard/documents", label: "Documents" },
  { href: "/dashboard/progress", label: "Progress" },
];

export default function NavLinks() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Dashboard navigation"
      className="flex items-center gap-1 rounded-2xl border border-white/70 bg-white/40 p-1 shadow-sm shadow-stone-900/5 backdrop-blur-2xl backdrop-saturate-150"
    >
      {links.map((link) => {
        const active = pathname === link.href;

        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-xl px-3 py-1.5 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60 ${
              active
                ? "bg-sage-100/80 text-sage-800 shadow-sm shadow-stone-900/5 ring-1 ring-sage-900/5   "
                : "text-stone-600 hover:bg-white/55 hover:text-stone-950   "
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
