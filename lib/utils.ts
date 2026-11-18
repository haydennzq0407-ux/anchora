// clsx 组合条件 className；ClassValue 是它允许接收的参数类型。
import { clsx, type ClassValue } from "clsx"; // 花括号选取命名导出；type表示仅导入类型；from指定依赖包。
import { twMerge } from "tailwind-merge"; // 导入合并Tailwind类名的函数。

// 组合 Tailwind 类并消除冲突，例如多个 padding 类最终保留有效的一项。
export function cn(...inputs: ClassValue[]) { // export开放给其他文件；...收集多个参数；[]表示数组类型；{}开始函数体。
  return twMerge(clsx(inputs)); // clsx组合条件类名；twMerge清理冲突类；嵌套括号表示内层先执行。
}

// This check can be removed, it is just for tutorial purposes
// 仅检查 Supabase 公共配置是否存在，供 proxy 决定是否执行会话检查。
export const hasEnvVars = // 导出常量；变量值跨行接在等号后。
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; // &&表示两项都存在才得到真值；点号逐层访问环境变量。
