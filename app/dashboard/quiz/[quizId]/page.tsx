import { Suspense } from "react"; // 导入React异步加载占位组件。
import QuizRunner from "./QuizRunner"; // 导入实际答题界面。

type QuizPageProps = { params: Promise<{ quizId: string }> }; // props类型；params异步解析为含字符串quizId的对象。

// 开了 cacheComponents 之后，读取 params 必须放在 Suspense 里面
async function QuizLoader({ params }: QuizPageProps) { // 异步组件；从参数对象解构params。
  const { quizId } = await params; // await等待路由参数，再解构ID。
  return <QuizRunner quizId={quizId} />; // JSX组件；属性quizId传入测验编号。
}

export default function QuizPage({ params }: QuizPageProps) { // 默认导出页面函数；接收props。
  return ( // 返回带加载占位的页面。
    <Suspense
      fallback={
        <div className="animate-pulse space-y-3" aria-busy="true">
          <div className="h-8 w-64 rounded-lg bg-neutral-200" />
          <div className="h-4 w-40 rounded bg-neutral-200" />
          <div className="h-48 rounded-2xl bg-neutral-200" />
        </div>
      }
    >{/* Suspense：异步加载边界；fallback：等待时显示的骨架屏。 */}
      <QuizLoader params={params} />
    </Suspense>
  );
}
