import { Suspense } from "react"; // 导入React异步加载边界组件。
import Logo from "@/app/components/Logo"; // 导入品牌Logo组件；@/为项目根目录别名。
import Navigation from "@/app/components/Navigation"; // 导入共用导航组件。
import Sidebar from "./Sidebar"; // 桌面端左侧导航。
import { logout } from "./actions"; // 导入服务端退出登录动作。

export default function DashboardLayout({ // 默认导出仪表盘布局；从props解构children。
  children,
}: { // 冒号开始参数类型对象。
  children: React.ReactNode; // children是React可渲染节点；分号结束类型字段。
}) { // )结束参数，{开始函数体。
  return ( // 返回包住所有dashboard页面的共享外壳。
    <div className="min-h-screen bg-stone-50 md:flex">{/* div是通用容器；min-h-screen=至少全屏高；bg-stone-50=浅石色背景。 */}
      {/* 桌面端侧边栏；Navigation 类组件读取路径，需要放进 Suspense。 */}
      <Suspense fallback={<div aria-hidden="true" className="hidden w-60 shrink-0 md:block" />}>
        <Sidebar />
      </Suspense>

      <div className="min-w-0 flex-1">
      <header className="sticky top-0 z-40 md:hidden border-b border-white/70 bg-[#fffaf4]/72 shadow-[0_8px_30px_rgba(105,69,44,0.06)] backdrop-blur-2xl backdrop-saturate-150">{/* header=页头；sticky固定在顶部；z-40层级；其余类设置边框、半透明底色、阴影和模糊。 */}
        <div className="mx-auto flex min-h-16 max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6 md:flex-nowrap">{/* 容器居中；flex为弹性布局；min-h/max-w控制尺寸；flex-wrap允许换行；gap-x/y为横纵间距；px/py为内距；sm/md是断点前缀。 */}
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 md:flex-none">{/* 主行布局；min-w-0允许收缩；flex-1占余宽；justify-between两端对齐；md:flex-none在中屏取消伸展。 */}
            <Logo href="/dashboard" />{/* Logo组件；href属性给出仪表盘首页路径。 */}
            <div className="hidden md:block">{/* 默认隐藏；md及以上显示为块元素。 */}
            {/* Navigation reads the current URL (usePathname). On dynamic routes such as
                /dashboard/quiz/[quizId] that is runtime data, so Next 16 with
                cacheComponents requires it to sit inside Suspense. */}
            <Suspense
              fallback={
                <div
                  aria-hidden="true"
                  className="h-8 w-56 animate-pulse rounded-lg bg-stone-100"
                />
              }
            >{/* Suspense展示fallback直到Navigation可渲染；fallback是占位骨架。 */}
              <Navigation
                ariaLabel="Dashboard navigation"
                activeStyle
                className="rounded-2xl border border-white/70 bg-white/40 p-1 shadow-sm shadow-stone-900/5 backdrop-blur-2xl backdrop-saturate-150"
                links={[
                  { href: "/dashboard", label: "Overview" },
                  { href: "/dashboard/chat", label: "Chat" },
                  { href: "/dashboard/documents", label: "Documents" },
                  { href: "/dashboard/progress", label: "Progress" },
                ]}
              />{/* ariaLabel提供读屏名称；activeStyle启用当前路径样式；className设外观；links数组给出四个导航目的地。 */}
            </Suspense>
            </div>
            <form action={logout} className="md:hidden">{/* form提交时调用Server Action logout；md:hidden在中屏以上隐藏。 */}
              <button
                type="submit"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-stone-600 transition hover:bg-white/60 hover:text-stone-900"
              >{/* type=submit提交表单；className设置按钮外观。 */}
                Logout{/* 按钮文字：退出。 */}
              </button>
            </form>
          </div>

          <div className="ml-auto hidden items-center gap-1 md:flex">{/* ml-auto把区域推到右侧；默认隐藏；md:flex在中屏显示横向按钮。 */}
            <form action={logout}> {/* 提交后执行退出登录Server Action。 */}
              <button
                type="submit"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-stone-600 transition hover:bg-white/60 hover:text-stone-900"
              >{/* button是按钮；type=submit提交form。 */}
                Logout{/* 显示退出文字。 */}
              </button>
            </form>
          </div>
          <div className="order-last w-full overflow-x-auto pb-1 md:hidden">{/* order-last排最后；w-full占满；overflow-x-auto横向溢出可滚动；md:hidden中屏以上隐藏。 */}
            <Suspense fallback={<div aria-hidden="true" className="h-8 w-56 animate-pulse rounded-lg bg-stone-100" />}>{/* fallback属性提供加载时占位；div自闭合；animate-pulse制作脉冲效果。 */}
              <Navigation
                ariaLabel="Dashboard navigation"
                activeStyle
                className="w-max rounded-2xl border border-white/70 bg-white/40 p-1 shadow-sm shadow-stone-900/5 backdrop-blur-2xl backdrop-saturate-150"
                links={[
                  { href: "/dashboard", label: "Overview" },
                  { href: "/dashboard/chat", label: "Chat" },
                  { href: "/dashboard/documents", label: "Documents" },
                  { href: "/dashboard/progress", label: "Progress" },
                ]}
              />{/* 移动端导航；w-max让内容决定宽度；links和ariaLabel含义同上。 */}
            </Suspense>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10 md:px-12 md:py-10">{children}{/* main=主要内容区；宽度居中；断点前后调整内距；{children}插入当前子页面。 */}</main>
      </div>
    </div>
  ); // )闭合return的JSX分组；分号结束语句。
} // }结束布局函数。
