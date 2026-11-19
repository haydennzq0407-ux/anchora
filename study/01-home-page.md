# 学习 01：首页 `app/page.tsx`

本笔记根据当前项目中的 `app/page.tsx` 重新生成。下面完整收录该文件；代码旁已有中文行内注释，按原样保留，方便逐行对照。代码块里的内容是学习材料，不要整段复制回项目。

## 先认识几个反复出现的符号

- `// ...` 是 TypeScript/JavaScript 单行注释；`/* ... */` 是块注释。
- `=` 表示赋值；`:` 用来分隔对象里的属性名和值；`,` 分隔多项；`;` 通常结束语句。
- `{ ... }` 在 JavaScript 对象中包住属性，在 JSX 标签中用于插入 JavaScript 表达式，具体含义看所在位置。
- `(...)` 包住函数参数或表达式；`[...]` 常用于数组或索引。`<Tag>...</Tag>` 是 JSX 元素，`/>` 是自闭合元素。
- `import` 导入模块；`export default` 默认导出模块内容；`function` 声明函数；`const` 声明不能重新赋值的变量；`=>` 创建箭头函数。
- JSX 的 `className` 用来指定 CSS 类；Tailwind 类名用来设置布局、颜色、尺寸和响应式行为。

## 完整代码（逐行含说明）

```tsx
// import=导入；Link=组件名；from=来源；字符串引号包住模块路径；分号结束语句。
import Link from "next/link";
// ./=当前目录；components/Logo=组件文件；默认导入名为 Logo。
import Logo from "./components/Logo";
import Navigation from "./components/Navigation";

// const=不可重新赋值的变量；features=功能清单；[]=数组；{}=对象；:=属性赋值；逗号分隔条目。
const features = [
  {
    title: "Upload materials", // title=标题；字符串=页面显示文字。
    description: "Bring your documents together in one organised study library.", // description=说明文字。
    paths: ["M21 15v4a2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M17 8l-5-5-5 5", "M12 3v12"], // paths=SVG路径数组；M/L/H/V等字母和数字组成绘图指令。
  },
  {
    title: "Generate quizzes", // title=标题属性；冒号后是字符串值。
    description: "Turn any document into practice questions in seconds.", // description=卡片副标题。
    paths: ["M22 11.08V12a10 10 0 1 1-5.93-9.14", "M22 4L12 14.01l-3-3"], // []表示数组；引号内是SVG绘图数据。
  },
  {
    title: "Ask questions", // 问答卡片标题。
    description: "Get answers grounded in the content you uploaded.", // 问答卡片说明。
    paths: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"], // SVG路径；数字是坐标/尺寸。
  },
  {
    title: "Improve weak topics", // 学习弱项卡片标题。
    description: "Focus your time where you need it the most.", // 学习弱项卡片说明。
    paths: ["M23 6l-9.5 9.5-5-5L1 18", "M17 6h6v6"], // 图标由两段SVG路径组成。
  },
]; // ]结束数组；分号结束变量声明。

// 产品介绍首页：品牌入口、注册/登录按钮和功能介绍卡片。
export default function Home() {
  // export=允许其他模块使用；default=默认导出；function=函数；Home=函数名；()无参数；{}包住函数体。
  return (
    <div className="relative min-h-screen overflow-hidden">{/* <...>创建元素；className是CSS类属性；relative=相对定位，min-h-screen=至少一屏高，overflow-hidden=裁切溢出内容；</div>闭合。 */}
      {/* soft top glow */}
      {/* 不响应鼠标事件的装饰性顶部渐变。 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-gradient-to-b from-indigo-50 to-transparent" />{/* 自闭合元素；pointer-events-none=不接收鼠标，absolute=绝对定位，inset-x-0=左右贴边，top-0=顶部0，-z-10=置于后层，h-[420px]=高420px，bg-gradient-to-b=背景向下渐变，from/to=起止颜色。 */}

      {/* 顶部导航：左侧品牌，右侧身份入口。 */}
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">{/* header=页头；mx-auto=水平居中，flex=弹性布局，h-16=高度，max-w-5xl=最大宽度，items-center=垂直居中，justify-between=两端对齐，px-6=左右内边距。 */}
        <Logo />{/* Logo=导入的品牌组件；/表示自闭合。 */}
        <Navigation
          ariaLabel="Account navigation"
          className="text-sm"
          links={[
            { href: "/auth/login", label: "Login" },
            { href: "/auth/register", label: "Register", variant: "primary" },
          ]}
        />
      </header>

      {/* 页面主要介绍内容。 */}
      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* 首屏主视觉：标题、产品说明和注册/登录行动按钮。 */}
        <section className="mx-auto max-w-2xl pb-16 pt-14 text-center sm:pb-20 sm:pt-28">{/* section=语义分区；max-w-2xl=最大宽度，pb/pt=下/上内边距，text-center=居中；sm:表示小屏断点及以上，pt-28=该尺寸顶部间距。 */}
          <span className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-medium text-neutral-600">{/* span=行内容器；inline-flex=行内弹性布局；items-center=垂直居中；gap-2=间距；rounded-full=全圆角；border=边框；bg=背景；px/py=横/纵内边距；text-xs=字号；font-medium=中等字重；text-neutral-600=文字颜色。 */}
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            Adaptive learning, powered by AI{/* Adaptive=自适应；learning=学习；powered by=由……驱动；AI=人工智能。 */}
          </span>

          <h1 className="mt-6 text-3xl font-semibold tracking-tight text-neutral-900 sm:text-5xl">{/* h1=最高级标题；mt-6=上边距；text-4xl=字号；font-semibold=半粗体；tracking-tight=字距紧；text-neutral-900=深色；sm:text-5xl=小屏起更大字号。 */}
            An AI-powered{" "}{/* An=一个；AI-powered=人工智能驱动的；{" "}=插入一个空格，花括号表示JS表达式，字符串双引号包住空格。 */}
            <span className="text-indigo-600">adaptive</span>{" "}{/* span=行内容器；text-indigo-600=靛蓝文字；adaptive=自适应；后一表达式插入空格。 */}
            study assistant{/* study=学习；assistant=助手。 */}
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-neutral-600">{/* p=段落；mx-auto=居中；mt-5=上边距；max-w-xl=最大宽度；text-base=基础字号；leading-relaxed=宽松行距；text-neutral-600=文字颜色。 */}
            Upload your study materials, generate quizzes, ask questions, and{/* Upload=上传；your=你的；study materials=学习资料；generate=生成；quizzes=测验；ask questions=提问；and=以及。 */}
            improve your weak topics.{/* improve=改善；weak topics=薄弱主题；句点结束句子。 */}
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">{/* div=通用容器；mt-9=上边距；flex-col=纵向排列；justify-center=主轴居中；gap-3=间距；sm:flex-row=小屏起横向排列。 */}
            <Link
              href="/auth/register"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-indigo-600 px-6 text-sm font-medium text-white transition hover:bg-indigo-500 sm:w-auto"
            >{/* Link内部链接；inline-flex=行内弹性布局；h-11=高度；w-full=全宽；items-center/justify-center=横纵居中；rounded-xl=大圆角；bg-indigo-600=靛蓝底；px-6=左右内距；text-sm=小字；font-medium=中等字重；text-white=白字；transition=过渡；hover:bg-indigo-500=悬停变浅；sm:w-auto=小屏起宽度自动。 */}
              Get started{/* Get started=开始使用。 */}
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-neutral-200 bg-white px-6 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 sm:w-auto"
            >{/* Link内部链接；inline-flex/h-11/w-full/items-center/justify-center/rounded-xl/px-6/text-sm/font-medium/transition/sm:w-auto含义见上；border=边框，border-neutral-200=浅灰边框，bg-white=白底，text-neutral-900=深色字，hover:bg-neutral-50=悬停极浅灰。 */}
              Login{/* Login=登录。 */}
            </Link>
          </div>
        </section>

        {/* 从 features 数据生成响应式功能卡片。 */}
        <section className="grid gap-4 pb-24 sm:grid-cols-2 lg:grid-cols-4">{/* grid=网格；gap-4=格间距；pb-24=底部内距；sm:grid-cols-2=小屏起两列；lg:grid-cols-4=大屏起四列。 */}
          {features.map((f) => ( // {}=插入JavaScript表达式；map=逐项转换数组；f=当前功能对象；=>=箭头函数；()包住返回的JSX。
            <div
              key={f.title}
              className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-neutral-300"
            >{/* 每张卡片的外层div；key=React列表项唯一标识；f.title=取当前对象的标题。rounded-2xl=大圆角，border=边框，bg-white=白底，p-5=内距，transition=过渡，hover:border-neutral-300=悬停时边框变灰。 */}
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">{/* 图标盒：flex居中；h/w=高/宽；rounded-lg=圆角；bg/text=背景/前景色。 */}
                <svg
                  className="h-[18px] w-[18px]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >{/* svg=矢量图容器；viewBox=内部坐标范围，左上(0,0)、宽高24；strokeWidth=笔画宽；aria-hidden=true表示辅助技术跳过装饰图。 */}
                  {f.paths.map((d) => ( // 对每段路径重复绘制；d=当前路径字符串。
                    <path key={d} d={d} />/* path=一段矢量线；key=React标识；d=绘图指令。 */
                  ))}
                </svg>
              </div>
              <h3 className="mt-4 text-sm font-semibold text-neutral-900">{/* h3=三级标题；mt-4=上边距；text-sm=小字号；font-semibold=半粗体；颜色为深灰。 */}
                {f.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-neutral-500">{/* 段落；mt-1.5=小上边距；text-sm=小字；leading-relaxed=宽松行距；text-neutral-500=灰色。 */}
                {f.description}
              </p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
```

## 阅读顺序

1. 从 `import` 和 `const features` 开始：看页面引用了哪些组件、卡片数据如何组织。
2. 读 `Home` 函数里的 `<header>` 和 `<main>`：它们描述页面的大体结构。
3. 最后读 `features.map(...)`：它把数组中的每一项转换成一张卡片。

## 一处值得留意的 JSX 写法

在 SVG 的 `<path />` 那一行，注释目前写成 `/* ... */` 紧跟 JSX 元素。JSX 中的注释通常要写成 `{/* ... */}`。如果浏览器把注释显示成页面文字，可将它改为 JSX 注释写法；本次只重建学习文件，没有改动页面代码。

