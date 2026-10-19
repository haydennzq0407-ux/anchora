// Suspense 在异步页面内容加载时展示占位布局。
import { Suspense } from "react";
import DashboardContent from "./DashboardContent";

// Dashboard 的路由入口：内容就绪前显示骨架屏。
export default function DashboardPage() {
  // DashboardContent 尚未完成加载时显示下面的骨架屏。
  return (
    <Suspense
      fallback={
        <div className="animate-pulse space-y-3" aria-busy="true">
          <div className="h-8 w-64 rounded-lg bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-4 w-40 rounded bg-neutral-200 dark:bg-neutral-800" />
          <div className="grid gap-4 pt-6 sm:grid-cols-2">
            <div className="h-32 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
            <div className="h-32 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
          </div>
        </div>
      }
    >
      {/* 异步读取用户资料并渲染 dashboard 主内容。 */}
      <DashboardContent />
    </Suspense>
  );
}
