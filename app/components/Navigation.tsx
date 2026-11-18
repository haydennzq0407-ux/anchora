"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavigationLink = {
  href: string;
  label: string;
  variant?: "primary";
};

export default function Navigation({
  links,
  ariaLabel = "Main navigation",
  activeStyle = false,
  className = "",
}: {
  links: NavigationLink[];
  ariaLabel?: string;
  activeStyle?: boolean;
  className?: string;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label={ariaLabel} className={`flex items-center gap-1 ${className}`}>
      {links.map((link) => {
        const active = activeStyle && pathname === link.href;

        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={
              link.variant === "primary"
                ? "rounded-lg bg-indigo-600 px-3.5 py-2 font-medium text-white transition hover:bg-indigo-500"
                : activeStyle
                  ? `rounded-xl px-3 py-1.5 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60 ${
                      active
                        ? "bg-sage-100/80 text-sage-800 shadow-sm shadow-stone-900/5 ring-1 ring-sage-900/5"
                        : "text-stone-600 hover:bg-white/55 hover:text-stone-950"
                    }`
                  : "rounded-lg px-3 py-2 font-medium text-neutral-600 transition hover:text-neutral-900"
            }
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
