"use client";

import Link from "next/link"; // 导入站内导航链接组件。
import { usePathname } from "next/navigation"; // 导入读取当前路径的Hook。

type NavigationLink = { // 单个导航链接的对象类型。
  href: string;
  label: string;
  variant?: "primary";
};

export default function Navigation({ // 默认导出导航组件；花括号从props解构属性。
  links,
  ariaLabel = "Main navigation",
  activeStyle = false,
  className = "",
}: { // 冒号后定义props对象类型。
  links: NavigationLink[];
  ariaLabel?: string;
  activeStyle?: boolean;
  className?: string;
}) {
  const pathname = usePathname(); // Hook返回当前浏览器路径。

  return ( // 返回导航栏JSX。
    <nav aria-label={ariaLabel} className={`flex items-center gap-1 ${className}`}>{/* nav=导航语义元素；aria-label提供读屏名称；模板字符串插入外部className。 */}
      {links.map((link) => { // {}插入JS表达式；map逐项渲染links；=>定义回调函数。
        const active = activeStyle && pathname === link.href; // &&要求启用activeStyle且路径完全相同。

        return ( // 当前链接的JSX。
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={ // 根据primary、activeStyle和active状态选择类名字符串。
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
            >{/* key帮助React识别列表项；href为链接地址；aria-current三元表达式仅激活时标记page。 */}
            {link.label}{/* 花括号插入当前链接label值。 */}
          </Link>
        );
      })}
    </nav>
  );
}
