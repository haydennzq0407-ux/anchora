// 使用 Next Link 进行站内快速导航。
import Link from "next/link"; // 导入Next站内链接组件；from后是模块路径。

// 可复用的品牌标识；调用方可传入链接地址，不传时回到首页。
export default function Logo({
  href = "/",
  compact = false, // compact=只显示图标，侧边栏收起时使用。
}: {
  href?: string;
  compact?: boolean;
}) { // 默认导出Logo函数；解构href；=提供首页默认值；?表示可选字符串。
  return ( // 返回JSX界面。
    <Link
      href={href}
      className="inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight text-neutral-900"
    >
      {/* href指定目标路径；className指定Tailwind样式；inline-flex=行内弹性布局，items-center=居中，gap-2=间距，font-semibold=半粗，tracking-tight=字距紧。 */}
      {/* A字母标志：span是行内容器；flex居中；h/w控制高宽；rounded-lg圆角；bg/text指定颜色。 */}
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">{/* <span开始标签；className属性名；引号包住样式类。 */}
        A{/* 文本节点：品牌图标字母。 */}
      </span>
      {/* 收起模式下文字只给读屏；否则用衬线标题字体。 */}
      <span className={compact ? "sr-only" : "font-display text-lg"}>Anchora</span>
    </Link>
  );
}
