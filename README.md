# Anchora

Anchora 是一个面向学习资料的 AI 学习助手。用户可以上传 PDF 或 Word（`.docx`）资料；系统会提取文字、切分内容、生成主题和语义向量，并据此提供语义搜索与练习测验。

## 功能

- **账户与个人学习空间**：使用 Supabase Auth 注册、登录和退出。
- **资料上传与管理**：上传 PDF / DOCX，查看处理状态，打开或删除资料；失败的文档可以重新处理。
- **自动解析资料**：提取 PDF 页面文字或 DOCX 纯文字，将内容切成带有来源页码的片段（chunk）。
- **主题整理**：使用聊天模型根据文档片段生成主题，并将片段关联到对应主题。
- **语义搜索**：将用户问题转换为 embedding，在文档片段中查找语义相近的内容。
- **AI 测验**：根据已处理的文档或主题生成选择题；答题由服务器判分，并返回解释、证据引用和可用的来源页码。
- **题目反馈**：用户可以提交题目问题报告。
- **主题掌握度 API**：根据历史答题计算主题掌握情况和复习计划；目前代码提供 API，Dashboard 尚未展示对应的掌握度页面。
- **界面主题切换**：支持浅色和深色主题。

## 文档处理流程

```text
选择 PDF / DOCX
  → 上传原文件到 Supabase Storage（study-documents）
  → 在 documents 表中创建文档记录
  → 调用 /api/documents/process
  → 下载文件并提取文字
  → 将文字分块（默认每块约 1000 字符，块间约 150 字符重叠）
  → 生成主题并为每个 chunk 生成 embedding
  → 保存 topics、document_chunks 和向量
  → 将文档状态标为 processed
```

PDF 按页提取文字并保留页码；扫描版、只有图片而没有文字层的 PDF 当前不会自动 OCR。DOCX 使用 Mammoth 提取纯文字：表格文字可提取，图片、页眉和页脚不会提取；DOCX 不记录页码。

## 技术栈

- [Next.js](https://nextjs.org/) App Router、React、TypeScript
- [Supabase](https://supabase.com/) Auth、PostgreSQL 和 Storage
- [OpenRouter](https://openrouter.ai/) 聊天模型与 embeddings API
- Tailwind CSS、Radix UI
- `pdf-parse` 解析 PDF，`mammoth` 提取 DOCX 文字，`zod` 校验模型输出和请求数据

## 本地运行

### 前置条件

- Node.js（建议使用当前维护中的 LTS 版本）和 npm
- 一个 Supabase 项目
- 一个 OpenRouter API Key，以及可用的聊天模型和 embedding 模型

### 安装

```bash
npm install
```

在项目根目录创建 `.env.local`：

```env
# Supabase 项目设置中提供
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key

# OpenRouter 服务端密钥；不要使用 NEXT_PUBLIC_ 前缀
OPENROUTER_API_KEY=your-openrouter-api-key

# 聊天模型：主题整理和未单独指定模型的聊天任务使用此模型
CHAT_MODEL=your-openrouter-chat-model

# 可选：分别覆盖主题和测验生成使用的聊天模型
TOPIC_MODEL=your-openrouter-topic-model
QUIZ_MODEL=your-openrouter-quiz-model

# 可选测验设置
QUIZ_VERIFY_ANSWERS=false
QUIZ_CONCURRENCY=2
QUIZ_TIME_BUDGET_MS=50000

# 可选：推理模型的推理强度（off、low、medium、high）
LLM_REASONING=off

# 可选：更换 embedding 模型；默认 nvidia/nemotron-3-embed-1b:free
EMBEDDING_MODEL=nvidia/nemotron-3-embed-1b:free
```

`TOPIC_MODEL`、`QUIZ_MODEL` 和 `EMBEDDING_MODEL` 可以省略；省略时，主题和测验使用 `CHAT_MODEL`，embedding 使用代码中的默认模型。请确认所选 OpenRouter 模型支持对应的聊天或 embedding 接口。

### Supabase 配置

应用需要 Supabase 数据库和 Storage 配置。上传代码使用 `study-documents` Storage bucket；数据库代码引用以下表：

- `profiles`
- `documents`
- `topics`
- `document_chunks`
- `quizzes`
- `questions`
- `quiz_attempts`
- `quiz_answers`
- `question_reports`

语义搜索还会调用 PostgreSQL RPC 函数 `match_document_chunks`，并依赖数据库中保存的向量数据。**当前仓库没有提供数据库迁移或建表 SQL**，因此需要先在自己的 Supabase 项目中建立与代码字段相符的表、Storage bucket、RPC 函数和访问策略。请根据项目中的 Supabase 查询及 Storage 调用配置访问权限；没有这些数据库对象时，应用无法完成对应功能。

### 启动开发服务器

```bash
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)。

其他脚本：

```bash
npm run build  # 构建生产版本
npm run start  # 启动生产服务器（先运行 build）
npm run lint   # 运行 ESLint
```

## 主要页面与 API

| 路径 | 说明 |
| --- | --- |
| `/` | 产品介绍、注册和登录入口 |
| `/auth/register`、`/auth/login` | 注册、登录 |
| `/dashboard` | 登录后的 Dashboard 和语义搜索 |
| `/dashboard/upload` | 上传 PDF / DOCX |
| `/dashboard/documents` | 管理、处理资料并生成测验 |
| `/dashboard/quiz/[quizId]` | 完成测验 |
| `POST /api/documents/process` | 提取、分块、生成主题和 embeddings |
| `POST /api/search` | 对问题生成 embedding 并搜索相似文档片段 |
| `POST /api/quiz/generate` | 生成并保存测验题目 |
| `POST /api/quiz/submit` | 判分并保存答题记录 |
| `POST /api/quiz/report` | 提交题目反馈 |
| `GET /api/mastery?documentId=...` | 查询文档的主题掌握度和复习计划 |

## 代码目录

```text
app/
  auth/                 注册与登录页面
  dashboard/            Dashboard、文档管理、上传和测验界面
  api/                  文档处理、搜索、测验和掌握度 API
  components/            共享 UI 组件
lib/
  chunking.ts            文本分块
  docx.ts                DOCX 文字提取
  topics.ts              主题整理与 chunk 归属
  openrouter.ts          Embedding API 调用
  llm.ts                 结构化聊天模型请求
  quiz.ts、grading.ts    测验生成和判分
  mastery.ts、report.ts  掌握度计算和反馈校验
  supabase/              Supabase 浏览器端、服务端和会话配置
```

## 支持范围与注意事项

- 上传支持 `.pdf` 和 `.docx`；旧版 `.doc` 不支持。
- PDF 解析依赖文档中存在可提取的文字层；扫描图片 PDF 需要先 OCR 后再上传。
- 主题和题目由模型生成，结果可能需要人工检查。测验提交前不会向答题页面公开正确答案。
- OpenRouter API Key 只应保存在服务端环境变量 `OPENROUTER_API_KEY` 中，不能加 `NEXT_PUBLIC_` 前缀，也不要提交 `.env.local` 到版本控制。
- 测验生成等外部模型请求需要网络连接，并可能受到模型可用性、速率限制和服务执行时长影响。

## 开发状态

此项目使用 Next.js App Router 与 Supabase。上传、处理、搜索和测验相关代码已接入应用流程。Dashboard 上的部分功能卡片仍显示 “Coming soon”；掌握度功能目前以 API 形式提供，尚未有对应的 Dashboard 展示页面。
