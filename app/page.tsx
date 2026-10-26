// Link 使用 Next 客户端导航，页面切换时不必整页重新加载。
import Link from "next/link";
import Logo from "./components/Logo";
import ThemeToggle from "./components/ThemeToggle";

// 首页功能卡片的数据；每个 paths 项是一段 SVG 图标路径。
const features = [
  {
    title: "Upload materials",
    description: "Bring your documents together in one organised study library.",
    paths: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M17 8l-5-5-5 5", "M12 3v12"],
  },
  {
    title: "Generate quizzes",
    description: "Turn any document into practice questions in seconds.",
    paths: ["M22 11.08V12a10 10 0 1 1-5.93-9.14", "M22 4L12 14.01l-3-3"],
  },
  {
    title: "Ask questions",
    description: "Get answers grounded in the content you uploaded.",
    paths: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"],
  },
  {
    title: "Improve weak topics",
    description: "Focus your time where you need it the most.",
    paths: ["M23 6l-9.5 9.5-5-5L1 18", "M17 6h6v6"],
  },
];

// 产品介绍首页：品牌入口、注册/登录按钮和功能介绍卡片。
export default function Home() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* soft top glow */}
      {/* 不响应鼠标事件的装饰性顶部渐变。 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-gradient-to-b from-indigo-50 to-transparent dark:from-indigo-950/30" />

      {/* 顶部导航：左侧品牌，右侧主题切换和身份入口。 */}
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
        <Logo />
        <nav className="flex items-center gap-1 text-sm">
          <ThemeToggle className="mr-1" />
          <Link
            href="/auth/login"
            className="rounded-lg px-3 py-2 font-medium text-neutral-600 transition hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-50"
          >
            Login
          </Link>
          <Link
            href="/auth/register"
            className="rounded-lg bg-indigo-600 px-3.5 py-2 font-medium text-white transition hover:bg-indigo-500 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400"
          >
            Register
          </Link>
        </nav>
      </header>

      {/* 页面主要介绍内容。 */}
      <main className="mx-auto max-w-5xl px-6">
        {/* 首屏主视觉：标题、产品说明和注册/登录行动按钮。 */}
        <section className="mx-auto max-w-2xl pb-20 pt-20 text-center sm:pt-28">
          <span className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-medium text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            Adaptive learning, powered by AI
          </span>

          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-neutral-900 sm:text-5xl dark:text-neutral-50">
            An AI-powered{" "}
            <span className="text-indigo-600 dark:text-indigo-400">adaptive</span>{" "}
            study assistant
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-neutral-600 dark:text-neutral-400">
            Upload your study materials, generate quizzes, ask questions, and
            improve your weak topics.
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/auth/register"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-indigo-600 px-6 text-sm font-medium text-white transition hover:bg-indigo-500 sm:w-auto dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400"
            >
              Get started
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-neutral-200 bg-white px-6 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 sm:w-auto dark:border-neutral-800 dark:bg-transparent dark:text-neutral-50 dark:hover:bg-neutral-900"
            >
              Login
            </Link>
          </div>
        </section>

        {/* 从 features 数据生成响应式功能卡片。 */}
        <section className="grid gap-4 pb-24 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div
              key={f.title}
              className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                <svg
                  className="h-[18px] w-[18px]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {f.paths.map((d) => (
                    <path key={d} d={d} />
                  ))}
                </svg>
              </div>
              <h3 className="mt-4 text-sm font-semibold text-neutral-900 dark:text-neutral-50">
                {f.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
                {f.description}
              </p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
