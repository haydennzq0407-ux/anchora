// 导航需要读取浏览器当前路由，因此是客户端组件。
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Dashboard 顶部导航的路径与显示文字。
const links = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/documents", label: "Documents" },
  { href: "/dashboard/upload", label: "Upload" },
];

// 根据当前 pathname 渲染链接，并高亮当前所在页面。
export default function NavLinks() {
  // 例如 /dashboard/documents；用于判断哪个导航项处于激活状态。
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1">
      {/* 遍历链接配置，为每个导航项生成 Next Link。 */}
      {links.map((link) => {
        // 路径完全相同才视为当前页。
        const active = pathname === link.href;

        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              active
                ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"
                : "text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-50"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
