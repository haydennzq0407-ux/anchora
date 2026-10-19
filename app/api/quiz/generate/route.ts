// NextResponse 用于将对象转换成 JSON HTTP 响应。
import { NextResponse } from "next/server";

// 创建与当前请求 cookie 关联的 Supabase 服务端客户端。
import { createClient } from "@/lib/supabase/server";
// 真正调用 AI 出题、检查题目质量的逻辑位于 lib/quiz.ts。
import { generateQuiz } from "@/lib/quiz";

// 部署平台允许这个 API 最长运行 60 秒；AI 请求可能需要较长时间。
export const maxDuration = 60;

// 用正则表达式检查请求中的文档 ID 是否符合 UUID 格式；i 表示忽略字母大小写。
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 请求没有提供有效题目数量时使用 5 题。
const DEFAULT_COUNT = 5;
// 限制一次请求最多生成 10 题，避免用户请求过大。
const MAX_COUNT = 10;

// 统一构造错误响应：前端会收到 success=false、错误文本及对应 HTTP 状态码。
function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// Next.js 会把这个 POST 函数作为本路由的 HTTP POST 处理入口。
export async function POST(request: Request) {
  try {
    // 初始化 Supabase 服务端客户端，后面用它验证用户并读写数据库。
    const supabase = await createClient();

    // 1. 登录检查：根据请求中的会话信息取得当前已验证用户。
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    // Auth 查询失败或没有用户，都视为未登录。
    if (authError || !user) {
      // 401 表示此请求没有通过身份验证。
      return fail("Please log in before generating a quiz.", 401);
    }

    // 2. 读取请求参数：documentId 必填，count 可选（1–10，默认 5）。
    // 如果正文不是合法 JSON，catch 将解析错误转成 null，后续统一按参数错误处理。
    const body = await request.json().catch(() => null);

    // body 必须存在；documentId 必须是字符串且符合 UUID 格式。
    if (!body || typeof body.documentId !== "string" || !UUID_PATTERN.test(body.documentId)) {
      // 400 表示客户端发送的参数格式不正确。
      return fail("A valid documentId is required.", 400);
    }

    // count 是整数时把范围夹在 1 到 10；不是整数或未提供时使用默认值 5。
    const count = Number.isInteger(body.count)
      // Math.max 确保至少 1 题，Math.min 确保最多 MAX_COUNT 题。
      ? Math.min(Math.max(body.count, 1), MAX_COUNT)
      : DEFAULT_COUNT;

    // 3. 查询文档，并确认它属于当前用户。
    const { data: document, error: documentError } = await supabase
      // 从 documents 表读取文档元数据。
      .from("documents")
      // 只取本接口后续需要的列，减少不必要的数据读取。
      .select("id, title, file_name, processing_status")
      // 文档 ID 必须等于请求里传入的 ID。
      .eq("id", body.documentId)
      // 所属用户必须是当前登录用户，避免访问他人的文档。
      .eq("user_id", user.id)
      // 最多返回一行；不存在时 data 会为空，不会仅因无记录抛错。
      .maybeSingle();

    // 查询发生数据库错误时记录详细日志，并向客户端返回通用错误。
    if (documentError) {
      console.error("Document query failed:", documentError);
      return fail("Unable to retrieve the document.", 500);
    }

    // 没有匹配行表示文档不存在，或它不属于当前用户。
    if (!document) {
      // 统一返回 404，不区分不存在和无权访问。
      return fail("Document not found or access denied.", 404);
    }

    // 只有 PDF 处理流程已完成的文档才有可供 AI 使用的 chunks。
    if (document.processing_status !== "processed") {
      return fail("This document has not finished processing.", 400);
    }

    // 4. 按原文顺序读取文档片段（chunk）及其主题 ID。
    const { data: chunks, error: chunksError } = await supabase
      // 片段内容保存在 document_chunks 表。
      .from("document_chunks")
      // 出题需要片段正文、ID、来源页码和 topic_id。
      .select("id, content, page_number, topic_id")
      // 只读取刚才确认过的这份文档的片段。
      .eq("document_id", document.id)
      // 按切块时生成的序号升序排列，恢复文档中的顺序。
      .order("chunk_index", { ascending: true });

    // 片段查询失败属于服务器/数据库错误。
    if (chunksError) {
      console.error("Chunk query failed:", chunksError);
      return fail("Unable to retrieve document content.", 500);
    }

    // 没有任何片段时，文档无法作为出题素材。
    if (!chunks || chunks.length === 0) {
      return fail("No document content was found.", 400);
    }

    // 读取这份文档的主题 ID 与名称；之后会把名称传给出题器。
    const { data: topics, error: topicsError } = await supabase
      .from("topics")
      // 这里只需要主题 ID 和显示名称。
      .select("id, name")
      // 限定在当前文档的主题。
      .eq("document_id", document.id);

    // 主题读取失败时无法可靠地为题目附加主题信息，因此返回服务器错误。
    if (topicsError) {
      console.error("Topic query failed:", topicsError);
      return fail("Unable to retrieve document topics.", 500);
    }

    // 构造 topic ID -> topic 名称的查找表。
    const topicNames = new Map<string, string>(
      // topics 为空时用空数组；每一行转换成 [id, name] 键值对。
      (topics ?? []).map((t: { id: string; name: string }) => [t.id, t.name])
    );

    // 5. 根据文档片段生成题目。生成器会检查证据、选项、重复题等，
    // 因此最终合格题目数量可能少于 count。
    const { questions, stats } = await generateQuiz({
      // 提供出题素材及其来源页码、主题 ID。
      chunks,
      // 让生成器能将片段的 topic_id 转成可展示的主题名称。
      topicNames,
      // 本次希望生成的题目数量。
      count,
      // 可用 QUIZ_MODEL 环境变量单独指定测验模型；未配置时传 undefined 使用默认模型。
      model: process.env.QUIZ_MODEL || undefined,
      // 只有环境变量严格等于字符串 "true" 时，才额外让模型复核答案。
      verifyAnswers: process.env.QUIZ_VERIFY_ANSWERS === "true",
      // 从环境变量读取并发请求数；为 0、无效数字或未配置时回退为 2。
      concurrency: Number(process.env.QUIZ_CONCURRENCY) || 2,
      // 从环境变量读取总时间预算（毫秒）；未配置或无效时使用 50 秒。
      budgetMs: Number(process.env.QUIZ_TIME_BUDGET_MS) || 50_000,
    });

    // 在服务器日志中记录生成统计，例如耗时、调用次数、拒绝原因和停止原因。
    console.log("[quiz] generation finished:", stats);

    // 没有任何题目通过生成与质量检查时，不创建空的测验记录。
    if (questions.length === 0) {
      // 502 表示本 API 调用的上游 AI 生成过程没有产生可用结果。
      return fail("The AI could not produce a valid question. Please try again.", 502);
    }

    // 6. 先保存测验主记录，再保存它包含的具体题目。
    const { data: quiz, error: quizError } = await supabase
      // 测验主记录存放在 quizzes 表。
      .from("quizzes")
      // 插入这份测验的基本信息。
      .insert({
        // 记录创建测验的用户。
        user_id: user.id,
        // 关联到本次出题使用的文档。
        document_id: document.id,
        // 标题优先采用文档标题；标题为空时退回文件名，再加上 quiz 后缀。
        title: `${document.title || document.file_name} quiz`,
        // 记录用户请求的题数；它可能与最终实际生成数不同。
        requested_count: count,
      })
      // 插入后只取测验 ID。
      .select("id")
      // 预期插入恰好一条测验记录。
      .single();

    // 如果插入失败，或没有返回新测验记录，就无法继续保存题目。
    if (quizError || !quiz) {
      console.error("Insert quiz failed:", quizError);
      return fail("Failed to save the quiz.", 500);
    }

    // 将每道生成题转换为数据库字段并批量写入 questions 表。
    const { data: saved, error: questionsError } = await supabase
      .from("questions")
      .insert(
        // map 为每道题构造一行数据库记录；index 是从 0 开始的数组下标。
        questions.map((q, index) => ({
          // 题目属于刚才创建的测验。
          quiz_id: quiz.id,
          // 保存题目所属用户，便于权限策略或查询使用。
          user_id: user.id,
          // 保存主题 ID 与名称，方便后续分类统计和展示。
          topic_id: q.topic_id,
          topic_name: q.topic_name,
          // 记录题目来自哪个文档片段，便于追溯证据来源。
          source_chunk_id: q.source_chunk_id,
          // 数据库题目位置从 1 开始，所以把数组下标加 1。
          position: index + 1,
          // 保存题干、选项和正确选项。
          question: q.question,
          options: q.options,
          correct_answer: q.correct_answer,
          // 保存解释和支持答案的原文引用；生成接口通常不会把它们返回给作答页面。
          explanation: q.explanation,
          evidence_quote: q.evidence_quote,
        }))
      )
      // 只取回每道题的数据库 ID 和 position，供下面生成响应时配对。
      .select("id, position");

    // 如果题目插入失败，执行清理，避免只留下没有题目的测验主记录。
    if (questionsError || !saved) {
      console.error("Insert questions failed:", questionsError);
      // 题目没存成功，把空的 quiz 也删掉，避免留下残缺数据
      // 删除结果未在这里检查；若删除也失败，quiz 记录仍可能残留。
      await supabase.from("quizzes").delete().eq("id", quiz.id);
      return fail("Failed to save the quiz questions.", 500);
    }

    // 构造 position -> 数据库题目 ID 的 Map，以便按原题目顺序填入响应。
    const idByPosition = new Map<number, string>(
      saved.map((row: { id: string; position: number }) => [row.position, row.id])
    );

    // 7. 准备返回给前端的数据。默认隐藏正确答案、解析和证据，
    // 答题者提交后由 submit API 在服务端判分；仅开发环境可用 reveal 参数调试。
    const reveal =
      // production 环境下无论查询参数如何，都不允许启用答案展示。
      process.env.NODE_ENV !== "production" &&
      // 非生产环境还必须在请求 URL 中带 ?reveal=1 才展示答案。
      new URL(request.url).searchParams.get("reveal") === "1";

    // 返回 JSON 格式的成功响应。
    return NextResponse.json({
      // 标记 API 执行成功。
      success: true,
      quiz: {
        // 新建测验的数据库 ID。
        id: quiz.id,
        // 测验所依据的文档 ID。
        document_id: document.id,
        // 用户要求生成的数量，以及实际成功生成的数量。
        requested: count,
        returned: questions.length,
        // 将内部题目对象转换成发送给前端的字段集合。
        questions: questions.map((q, index) => ({
          // 用题目位置找到数据库生成的 ID；位置也是题目在测验中的序号。
          id: idByPosition.get(index + 1),
          position: index + 1,
          // 给前端返回主题、题干、选项和原文页码。
          topic: q.topic_name,
          question: q.question,
          options: q.options,
          source_page_number: q.source_page_number,
          // 条件展开：调试模式返回答案、解析、原文证据；普通模式展开空对象，即不含这些字段。
          ...(reveal
            ? {
                correct_answer: q.correct_answer,
                explanation: q.explanation,
                evidence_quote: q.evidence_quote,
              }
            : {}),
        })),
      },
      // 生成统计也只在调试模式返回，正常作答接口不暴露这些内部信息。
      ...(reveal ? { stats } : {}),
    });
  } catch (error) {
    // 捕获上述步骤未单独处理的异常，并把详细原因留在服务器日志中。
    console.error("Quiz generation API error:", error);
    // 对客户端返回通用 500 错误，避免泄露服务器内部异常细节。
    return fail("An unexpected error occurred while generating the quiz.", 500);
  }
}
