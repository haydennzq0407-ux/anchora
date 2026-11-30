import Logo from "@/app/components/Logo"; // 登录、注册页共用的品牌标识。

// 登录/注册共用外壳：大屏左侧品牌面板 + 右侧表单；小屏隐藏左侧，保持原来的居中表单。
export default function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen bg-neutral-50">
      {/* 左侧品牌面板：lg 以上才显示。 */}
      <aside className="hidden flex-1 flex-col justify-between bg-coral-800 p-16 text-coral-50 lg:flex">
        <span className="font-display text-3xl font-semibold">Anchora</span>
        <div>
          <p className="max-w-md font-display text-4xl font-semibold leading-tight">
            Turn your study materials into practice.
          </p>
          <p className="mt-4 max-w-sm text-coral-100/90">
            Upload a PDF or Word file, ask questions, and take quizzes that track what you actually know.
          </p>
        </div>
        <p className="text-sm text-coral-100/80">Answers always link back to the page they came from.</p>
      </aside>

      {/* 右侧表单区。 */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className="mt-8 w-full max-w-sm lg:mt-0 lg:max-w-md">
          <div className="mb-6">
            <h1 className="font-display text-4xl font-semibold tracking-tight text-neutral-900">{title}</h1>
            <p className="mt-2 text-neutral-600">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
