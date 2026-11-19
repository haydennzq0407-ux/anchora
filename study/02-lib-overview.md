# 学习 02：`lib/` 代码库说明

## `lib/` 是什么

`lib/` 是 library（共享代码库）的缩写。这里放的是多个页面或 API 都会用到的逻辑，例如连接数据库、读取上传文件、生成测验和计算学习掌握度。它通常不直接画出网页，而是把可复用的工作封装成函数、类型和常量，再由 `app/` 调用。

本项目的 `lib/` 有约 20 个 TypeScript 文件。下面先给出地图和推荐阅读路线；如果逐个文件拆开学习，建议从短小、依赖少的模块起步。

## 推荐阅读顺序

| 顺序 | 文件 | 为什么从这里学 |
|---|---|---|
| 1 | `lib/utils.ts` | 很短，学习导入、函数、参数展开和工具函数。 |
| 2 | `lib/supabase/client.ts`、`lib/supabase/server.ts` | 认识浏览器和服务器分别如何连接 Supabase、cookie 如何参与登录。 |
| 3 | `lib/chunking.ts`、`lib/docx.ts` | 学习类型定义，以及如何把文件文字整理成片段。 |
| 4 | `lib/upload.ts`、`lib/documents-cleanup.ts` | 把文件校验、上传、处理状态和清理流程串起来。 |
| 5 | `lib/llm.ts`、`lib/openrouter.ts` | 了解项目如何请求 AI 模型和向量服务。 |
| 6 | `lib/quiz.ts`、`lib/grading.ts` | 学习出题、校验题目和判分。 |
| 7 | `lib/topics.ts`、`lib/summaries.ts` | 学习主题分类和摘要生成。 |
| 8 | `lib/chat.ts`、`lib/assistant.ts` | 逻辑较多，涉及聊天历史、检索来源、路由和流式回复，适合最后看。 |
| 9 | `lib/mastery.ts`、`lib/mastery-data.ts` | 学习如何从答题记录计算掌握度并读取所需数据。 |
| 10 | `lib/quiz-summary.ts`、`lib/report.ts` | 两个小模块，分别格式化测验结果和校验反馈原因。 |

## 每个文件负责什么

### 通用和 Supabase

- **`utils.ts`**：提供 `cn()`，组合 CSS/Tailwind 类名并清理互相冲突的类；还导出 `hasEnvVars`，检查 Supabase 公共环境变量是否配置。
- **`supabase/client.ts`**：创建浏览器端 Supabase 客户端，给客户端组件调用登录、查询等功能。
- **`supabase/server.ts`**：创建服务器端 Supabase 客户端，从当前请求 cookie 读取会话，并尝试写回刷新后的认证 cookie。
- **`supabase/proxy.ts`**：在 Next.js 请求代理层更新或校验会话 cookie；它连接请求、响应与 Supabase Auth。

### 上传和文档处理

- **`upload.ts`**：检查浏览器选择的文件类型和大小，定义上传阶段及错误类型，并协调上传文件、创建文档记录、触发后续处理。
- **`documents-cleanup.ts`**：集中处理未完成或过期文档的清理，维护数据库文档记录与 Storage 文件的一致性。
- **`docx.ts`**：调用 `mammoth` 从 `.docx` 文件中抽取纯文字。Word 页数会因排版变化，所以这里不提供可靠页码。
- **`chunking.ts`**：把长文本拆成较小片段，并记录每片段的页码；这些片段可用于向量检索、聊天和出题。

典型文档处理链：上传文件 → 提取文字 → 切成 chunks（片段）→ 保存或建立向量数据 → 聊天/测验引用这些片段。

### AI 模型和生成内容

- **`openrouter.ts`**：调用 OpenRouter 的嵌入（embedding）接口，把文本转换成数字向量，供相似内容检索使用。
- **`llm.ts`**：封装结构化 AI 请求；结合 Zod schema 验证模型输出，避免后续代码直接相信不受约束的 JSON。
- **`topics.ts`**：让模型根据文档片段给主题分类，并生成可保存的主题分配结果。
- **`summaries.ts`**：按主题和整份文档生成摘要，支持分组/抽样文本、检查已有摘要，以及组合成聊天可读的摘要内容。
- **`quiz.ts`**：定义测验题目结构、生成题目、检查题目质量，并提供文本标准化、选项打乱等辅助逻辑。
- **`quiz-summary.ts`**：把一次测验结果整理成简洁的文字摘要。
- **`report.ts`**：定义用户反馈题目的原因列表，并用 Zod 校验反馈数据。

### 聊天和学习进度

- **`chat.ts`**：聊天底层逻辑，包括请求校验、历史消息整理、系统提示、检索来源、SSE 流式事件解析、模型流式回复和用户可读错误。
- **`assistant.ts`**：较高层的聊天助手逻辑。它判断用户意图（例如出题、看摘要、查看进度），把自然语言转成结构化路由，再生成回复文本。
- **`mastery.ts`**：纯计算逻辑：根据答题记录得分、近期趋势和阈值，计算各主题掌握程度，并生成复习计划。
- **`mastery-data.ts`**：从 Supabase 读取计算掌握度所需的主题和答题数据，并整理成 `mastery.ts` 能消费的结构。

## 关键概念

- **类型（`type`）**：给 TypeScript 的形状说明，例如某个对象必须有 `title` 字符串。类型检查主要发生在开发/编译阶段。
- **函数（`function`）**：可重复执行的一段逻辑。输入写在 `()` 中，返回值由 `return` 给出。
- **异步（`async` / `await`）**：网络请求、数据库和文件解析可能需要等待；`async` 函数返回 Promise，`await` 等待 Promise 的结果。
- **Promise**：代表将来才会拿到的结果。常见写法是 `Promise<string>`，意思是“稍后得到字符串”。
- **Schema**：数据规则说明。这里用 Zod 在程序运行时检查 API 输入或模型输出。
- **Supabase**：项目使用的后端服务，提供数据库、文件 Storage 和用户认证。
- **Embedding（向量）**：把文字映射为一串数字，让系统可以按含义相似度查找文本，而非只匹配完全相同的词。
- **Chunk（片段）**：从长文档切出的一小段文字，利于检索、引用和控制模型输入长度。
- **SSE**：服务器发送事件（Server-Sent Events），让服务器可以持续把 AI 回复片段发送到浏览器。
- **`import type`**：只导入 TypeScript 类型；类型会在编译后消失，不会变成浏览器运行代码。
- **`|` 和 `&`**：`|` 表示“其中一种”（联合类型），`&` 表示“同时具备”（交叉类型）。
- **`!`**：在 `process.env.X!` 这类代码中是 TypeScript 非空断言，告诉类型检查器“我保证这里有值”；它本身不会替你检查环境变量是否真的配置。

## 文件之间的关系

```text
app 页面 / API
    ├── Supabase 客户端 ── 数据库、Storage、用户会话
    ├── upload ── docx/pdf 提取 ── chunking ── topics / embeddings
    ├── llm ── quiz / summaries / assistant
    ├── chat ── 检索片段、流式回复、来源引用
    └── mastery-data ── mastery ── 学习进度与复习计划
```

这里的箭头表示常见的数据流，不代表每个文件只会被一个模块调用。实际调用位置可以在项目根目录运行 `rg "函数名" app lib` 搜索。

## 新手第一站：`utils.ts`

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- 第 1 行从 `clsx` 包导入两个命名导出。`type ClassValue` 只用于类型检查；`clsx` 是运行时函数。
- 第 2 行导入 `twMerge`，它负责识别 Tailwind 类之间的冲突。
- `export` 让其他文件能够导入 `cn`。
- `...inputs` 是剩余参数语法：调用者传入多个参数后，它们会被收集成数组 `inputs`。
- `ClassValue[]` 表示这个数组里的每一项都必须符合 `ClassValue` 类型。
- `clsx(inputs)` 先把字符串、条件对象等组合成 class 字符串。
- `twMerge(...)` 再消除 Tailwind 冲突，例如同时传入 `px-2` 和 `px-4` 时保留后者的有效效果。

下一步适合逐行读 `supabase/client.ts` 和 `supabase/server.ts`，因为它们能帮助你理解页面如何知道当前用户是谁。
