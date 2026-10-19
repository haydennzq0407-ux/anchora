// clsx 组合条件 className；ClassValue 是它允许接收的参数类型。
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// 组合 Tailwind 类并消除冲突，例如多个 padding 类最终保留有效的一项。
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// This check can be removed, it is just for tutorial purposes
// 仅检查 Supabase 公共配置是否存在，供 proxy 决定是否执行会话检查。
export const hasEnvVars =
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
