// Next.js 用 Metadata 类型检查页面标题、描述等 SEO 元数据。
import type { Metadata } from "next"; // import=导入；type=只导入类型；花括号选取Metadata；from指定模块；分号结束。
// Geist 是全站使用的字体，由 Next 字体优化功能加载。
import { Fraunces, Geist } from "next/font/google"; // Geist=字体函数；/表示模块路径层级。
// 引入 Tailwind 和主题颜色变量等全局样式。
import "./globals.css"; // CSS副作用导入；./指当前目录；.css是样式文件。

// 部署在 Vercel 时用部署域名生成 metadata URL；本地开发时使用 localhost。
const defaultUrl = process.env.VERCEL_URL // const=不可重新赋值；点号访问对象属性；VERCEL_URL是环境变量。
  ? `https://${process.env.VERCEL_URL}` // ?=条件运算符“如果有值”；反引号模板字符串；${}=插入变量；https://是协议前缀。
  : "http://localhost:3000"; // :=否则；字符串是本地开发网址；冒号、端口3000组成地址。

// 这些元数据会作为整个站点的默认标题与描述。
export const metadata: Metadata = { // export=导出；const=常量；metadata=变量名；: Metadata=类型标注；{}包住属性对象。
  metadataBase: new URL(defaultUrl), // metadataBase=网址基准；new创建对象；URL(...)调用构造函数；括号传入defaultUrl。
  title: "Anchora — AI-Powered Adaptive Study Assistant", // title=站点标题；引号内为显示文字；破折号分隔品牌与说明。
  description: // description=描述属性；冒号表示属性值从下一行开始。
    "Upload your study materials, generate quizzes, ask questions, and improve your weak topics.", // 页面简介；逗号分隔对象属性。
}; // }结束对象；分号结束赋值语句。

// 配置 Geist 字体；variable 生成 CSS 变量，swap 可先显示回退字体再替换。
const geistSans = Geist({ // 调用Geist字体函数；()传参；{}是选项对象；结果存入geistSans。
  variable: "--font-geist-sans", // variable=CSS变量名；双短横线表示自定义CSS变量。
  display: "swap", // display=字体加载策略；swap=加载时先用备用字体。
  subsets: ["latin"], // subsets=字符集列表；[]数组；latin=拉丁字母集。
}); // })分别结束对象和函数调用；分号结束常量声明。

// 标题衬线字体，生成 --font-fraunces 变量供 Tailwind 的 font-display 使用。
const fraunces = Fraunces({
  variable: "--font-fraunces",
  display: "swap",
  subsets: ["latin"],
});

// 根布局包住 app 下所有页面，是全站 HTML 外壳。
export default function RootLayout({ // export default=默认导出；function=函数；RootLayout=函数名；{}从参数对象解构属性。
  children, // children=传入的页面内容；逗号表示参数对象还有其他属性。
}: Readonly<{ // }结束解构；:=参数类型；Readonly表示只读；<...>包住泛型类型参数。
  children: React.ReactNode; // children属性类型为React可渲染节点；冒号分隔属性名和类型；分号结束类型成员。
}>) { // }>结束类型；)=结束参数列表；{开始函数体。
  return ( // return=返回要渲染的元素；圆括号跨行包住JSX。
    <html lang="en">{/* html=根HTML元素；lang=en声明页面语言为英语；标签尖括号表示开始/结束。 */}
      {/* 应用字体和抗锯齿。 */}
      <body className={`${geistSans.className} ${fraunces.variable} antialiased`}>{/* body=页面主体；className=CSS类；反引号模板字符串；${...}=插入字体类；点号取className属性；空格分隔两个类；antialiased=平滑字体。 */}
        {children}{/* 花括号把JS变量插入JSX；children就是当前页面内容。 */}
      </body>
    </html>
  ); // )结束return的JSX分组；;结束return语句。
} 
