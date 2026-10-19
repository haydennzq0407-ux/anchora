// Next.js 用 Metadata 类型检查页面标题、描述等 SEO 元数据。
import type { Metadata } from "next";
// Geist 是全站使用的字体，由 Next 字体优化功能加载。
import { Geist } from "next/font/google";
// ThemeProvider 在客户端管理系统、浅色和暗色主题。
import { ThemeProvider } from "next-themes";
// 引入 Tailwind 和主题颜色变量等全局样式。
import "./globals.css";

// 部署在 Vercel 时用部署域名生成 metadata URL；本地开发时使用 localhost。
const defaultUrl = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : "http://localhost:3000";

// 这些元数据会作为整个站点的默认标题与描述。
export const metadata: Metadata = {
  metadataBase: new URL(defaultUrl),
  title: "Anchora — AI-Powered Adaptive Study Assistant",
  description:
    "Upload your study materials, generate quizzes, ask questions, and improve your weak topics.",
};

// 配置 Geist 字体；variable 生成 CSS 变量，swap 可先显示回退字体再替换。
const geistSans = Geist({
  variable: "--font-geist-sans",
  display: "swap",
  subsets: ["latin"],
});

// 根布局包住 app 下所有页面，是全站 HTML 外壳。
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // hydration 时主题可能由客户端修正，因此抑制 html 上对应的差异警告。
  return (
    <html lang="en" suppressHydrationWarning>
      {/* 应用字体和抗锯齿；ThemeProvider 让子页面都可以切换主题。 */}
      <body className={`${geistSans.className} antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
