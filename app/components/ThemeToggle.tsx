// 该按钮依赖浏览器中的主题状态，所以必须是客户端组件。
"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

// 切换主题的按钮；className 用于让页面布局传入额外样式。
export default function ThemeToggle({ className = "" }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();

  // SSR 阶段不知道浏览器最终主题；等挂载后再渲染正确图标，避免 hydration 不一致。
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // 根据解析后的实际主题决定按钮文案和图标。
  const isDark = mounted && resolvedTheme === "dark";
  const label = mounted
    ? isDark
      ? "Switch to light mode"
      : "Switch to dark mode"
    : "Toggle theme";

  // 按钮点击时在系统当前解析的浅色/暗色主题之间切换。
  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-50 ${className}`}
    >
      {/* 挂载前显示占位；暗色时显示太阳（切回浅色），浅色时显示月亮（切到暗色）。 */}
      {!mounted ? (
        <span className="h-4 w-4" />
      ) : isDark ? (
        // sun
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      ) : (
        // moon
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  );
}
