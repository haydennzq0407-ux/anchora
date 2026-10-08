import { Suspense } from "react";
import DashboardContent from "./DashboardContent";

export default function DashboardPage() {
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
      <DashboardContent />
    </Suspense>
  );
}
