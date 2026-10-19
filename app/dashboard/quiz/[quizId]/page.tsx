import { Suspense } from "react";
import QuizRunner from "./QuizRunner";

type QuizPageProps = { params: Promise<{ quizId: string }> };

// 开了 cacheComponents 之后，读取 params 必须放在 Suspense 里面
async function QuizLoader({ params }: QuizPageProps) {
  const { quizId } = await params;
  return <QuizRunner quizId={quizId} />;
}

export default function QuizPage({ params }: QuizPageProps) {
  return (
    <Suspense
      fallback={
        <div className="animate-pulse space-y-3" aria-busy="true">
          <div className="h-8 w-64 rounded-lg bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-4 w-40 rounded bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-48 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
        </div>
      }
    >
      <QuizLoader params={params} />
    </Suspense>
  );
}
