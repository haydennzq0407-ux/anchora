// 使用 Next Link 进行站内快速导航。
import Link from "next/link";

// 可复用的品牌标识；调用方可传入链接地址，不传时回到首页。
export default function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight text-neutral-900 dark:text-neutral-50"
    >
      {/* A 字母方块是简化图标，后面是产品名称。 */}
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white dark:bg-indigo-500 dark:text-white">
        A
      </span>
      Anchora
    </Link>
  );
}
