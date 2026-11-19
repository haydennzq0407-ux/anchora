# 学习 03：`app/api/` 接口说明

## API 是什么

API 是前端与服务器之间的约定。页面把请求发到一个地址，服务器读取参数、检查登录权限、执行数据库或 AI 操作，再用 HTTP 状态码和 JSON 数据回应。

在 Next.js App Router 里，`app/api/某路径/route.ts` 会成为 API 路由。例如 `app/api/quiz/generate/route.ts` 对应 `/api/quiz/generate`。文件导出的 `GET`、`POST` 等函数决定它接受哪种 HTTP 方法。

## 这个项目的接口地图

| 方法与地址 | 文件 | 用途 |
|---|---|---|
| `POST /api/documents/process` | `documents/process/route.ts` | 读取已上传文件，抽取文字、切片、生成向量和主题/摘要数据。 |
| `POST /api/documents/discard` | `documents/discard/route.ts` | 删除当前用户未完成的上传，或清扫遗留的未完成文档。 |
| `POST /api/search` | `search/route.ts` | 把搜索问题转成向量，查询语义相似的文档片段。 |
| `POST /api/chat` | `chat/route.ts` | 聊天入口：判断意图、检索文档、回答问题或返回进度/摘要/测验确认卡片。 |
| `GET /api/mastery?documentId=...` | `mastery/route.ts` | 获取指定文档各主题的掌握情况。 |
| `POST /api/quiz/generate` | `quiz/generate/route.ts` | 根据文档（可选某主题）生成测验。 |
| `GET /api/quiz/[quizId]` | `quiz/[quizId]/route.ts` | 读取作答用的测验题目；不会把正确答案发给浏览器。 |
| `POST /api/quiz/submit` | `quiz/submit/route.ts` | 提交答案，由服务器判分并保存作答结果。 |
| `GET /api/quiz/[quizId]/result` | `quiz/[quizId]/result/route.ts` | 读取测验最近一次作答摘要。 |
| `POST /api/quiz/report` | `quiz/report/route.ts` | 报告题目有误、含糊或偏题等问题。 |

方括号目录 `[quizId]` 是动态路由片段。例如请求 `/api/quiz/abc...` 时，Next.js 把 `abc...` 作为 `quizId` 参数传给函数。

## 每个接口做什么

### 文档处理

`POST /api/documents/process` 接受文档 ID。服务器先确认用户已登录且文档属于该用户，再从 Storage 读取 PDF 或 DOCX，提取文本并调用 `lib/chunking.ts` 切块。之后会生成 embeddings、分配主题并准备摘要。这是一个较长任务，因此设置了执行时间上限。

`POST /api/documents/discard` 接受可选的 `documentId`。提供 ID 时尝试删除这份未成功处理的文档；不提供时清理当前用户遗留的未完成记录。成功处理的文档会被拒绝删除，以免误删。

### 搜索和聊天

`POST /api/search` 接受 `{ "query": "搜索文字" }`。接口调用 `lib/openrouter.ts` 生成查询向量，再通过数据库 RPC 查找相似片段。没有登录会返回 `401`，缺少有效查询会返回 `400`。

`POST /api/chat` 接受文档 ID 和消息列表，最后一条消息应是用户刚输入的问题。服务器校验登录、文档归属和处理状态，然后根据意图处理：使用文档片段回答、改写上次回答、展示主题/学习进度/摘要，或提议开始测验。回复通过 SSE（服务器发送事件）逐条传送，所以前端可以边收到边显示。聊天历史由浏览器随请求发送，服务器不会保存聊天内容。

### 测验和学习进度

`POST /api/quiz/generate` 接受 `documentId`，可选 `count`（题数）和 `topicId`。服务器限制题数、确认文档归属及处理状态，再调用 `lib/quiz.ts` 生成题目并保存。

`GET /api/quiz/[quizId]` 只发送题目、选项等作答需要的信息，避免把正确答案、解析和证据提前泄露给浏览器。

`POST /api/quiz/submit` 接受测验 ID、每题选择和可选开始时间。服务器读取正确答案，在服务器端判分并保存 attempt（一次作答记录），再返回结果。不要在浏览器端判定正确答案，因为浏览器代码和请求都由用户控制。

`GET /api/quiz/[quizId]/result` 检查测验属于当前用户，然后读取最近一次作答。若从未作答，会以 `attempted: false` 表示尚无结果。

`GET /api/mastery?documentId=...` 通过 URL 查询参数取得文档 ID，确认文档属于当前用户，再调用 `lib/mastery-data.ts` 汇总各主题掌握数据。

`POST /api/quiz/report` 接收题目 ID 和报告原因。用 `lib/report.ts` 中的 Zod schema 校验内容，确认题目属于当前用户后写入报告。对同一用户同一题目再次提交时，会更新已有报告。

## 常见执行顺序

```text
浏览器选择文档
  → POST /api/documents/process
  → 数据库中有文本片段、向量、主题和摘要
  → POST /api/chat 或 POST /api/quiz/generate
  → GET /api/quiz/[quizId] 取题
  → POST /api/quiz/submit 交卷
  → GET /api/quiz/[quizId]/result 或 GET /api/mastery 查看结果
```

## API 路由里常见的语法

```ts
export async function POST(request: Request) {
  const body = await request.json();
  return NextResponse.json({ success: true, data: body });
}
```

- `export`：让 Next.js 找到这个处理函数。
- `async`：函数可能等待网络、数据库等异步操作。
- `function POST`：函数名 `POST` 对应 HTTP POST 方法。
- `(request: Request)`：参数 `request` 的类型是 Web 标准 `Request`。
- `{` 与 `}`：包住函数体；函数体里的语句按顺序运行。
- `await request.json()`：读取请求体并解析 JSON；`await` 等待解析完成。
- `return`：结束函数并把响应交回 Next.js。
- `NextResponse.json(...)`：创建 JSON HTTP 响应。
- `{ success: true, data: body }`：对象字面量；`success`、`data` 是属性，`body` 是 `data` 的值。

## 常见 HTTP 状态码

- `200`：请求成功（多数 `NextResponse.json` 默认使用此状态）。
- `400`：请求内容不符合要求，例如 ID 格式无效或缺少字段。
- `401`：没有有效登录会话。
- `404`：资源不存在，或不属于当前用户。
- `409`：请求与资源当前状态冲突，例如试图删除已处理完成的文档。
- `500`：服务器、数据库或外部服务处理失败。

## 新手阅读建议

先读逻辑最清楚的 `app/api/mastery/route.ts`：它示范了创建 Supabase 客户端、检查登录、读取参数、验证资源归属、返回 JSON 这条典型流程。然后看 `app/api/quiz/generate/route.ts`，再看较复杂的 `app/api/chat/route.ts`。
