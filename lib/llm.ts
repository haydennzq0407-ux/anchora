// Zod schema 同时用于生成 JSON Schema 和校验模型返回结果。
import { z } from "zod";

const CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";

// 在 .env.local 里设置 CHAT_MODEL 即可更换模型，不用改代码
// 默认聊天模型来自环境变量；调用方可传 model 覆盖它。
export const CHAT_MODEL = process.env.CHAT_MODEL;

type Message = { role: "system" | "user"; content: string };

// chatJSON 的泛型参数 T 让返回值类型与传入的 Zod schema 相对应。
type ChatJSONOptions<T extends z.ZodType> = {
  name: string; // 给 JSON schema 起的名字，也用于日志
  schema: T; // 期望的输出结构（zod）
  messages: Message[];
  temperature?: number;
  maxTokens?: number;
  attempts?: number; // 总共最多尝试几次（含第一次）
  model?: string; // 不填则用 CHAT_MODEL
  timeoutMs?: number; // 单次请求的超时时间
};

/**
 * 三档"让模型输出 JSON"的方式，从最严格到最宽松：
 * - json_schema：由服务端强制符合 schema（最可靠，但不是每个端点都支持）
 * - json_object：服务端保证输出是合法 JSON
 * - prompt：只靠提示词要求 JSON，再由 zod 校验
 * 不管哪一档，最终都会用 zod 校验，所以结果的结构是有保证的。
 */
type Mode = "json_schema" | "json_object" | "prompt";
const MODES: Mode[] = ["json_schema", "json_object", "prompt"];

// 记住每个模型能用哪一档，避免之后每次都先失败一次
// 模型名称 -> 已知可用的 JSON 输出模式，减少重复失败请求。
const modeCache = new Map<string, Mode>();

// Error 对象取 message，其余未知类型转成字符串用于日志。
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

// 在 .env.local 里用 LLM_REASONING 控制推理模型的"思考"：off | low | medium | high
// 不设置则不发送，保持模型默认行为。
// 把环境配置转成 OpenRouter 可接受的 reasoning 参数；未识别值则不发送。
function reasoningParam(): Record<string, unknown> | undefined {
  const setting = process.env.LLM_REASONING?.trim().toLowerCase();

  if (setting === "off") return { enabled: false };
  if (setting === "low" || setting === "medium" || setting === "high") return { effort: setting };

  return undefined;
}

// 记住"不接受 reasoning 参数"的模型，之后不再发送
const modelsWithoutReasoning = new Set<string>();

// 指数退避重试前的异步等待。
function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// 把输出里的 JSON 找出来：先去掉 ```json 包裹，不行再截取第一个 { 到最后一个 }
// 从模型文本中解析 JSON；模型有时会把 JSON 放在 Markdown 围栏里。
function extractJSON(text: string): unknown {
  const stripped = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");

  try {
    return JSON.parse(stripped);
  } catch {
    const start = stripped.indexOf("{");
    const end = stripped.lastIndexOf("}");

    if (start !== -1 && end > start) {
      return JSON.parse(stripped.slice(start, end + 1));
    }

    throw new Error("No JSON object found in the model output.");
  }
}

// 非 json_schema 模式下，把 schema 写进系统提示词
// 对不支持结构化输出的模型，把 JSON Schema 作为普通提示附加进去。
function withSchemaInstruction(messages: Message[], jsonSchema: unknown): Message[] {
  const instruction =
    "\n\nReturn ONLY a JSON object, with no markdown and no commentary, " +
    "that matches this JSON schema:\n" +
    JSON.stringify(jsonSchema);

  const index = messages.findIndex((m) => m.role === "system");

  if (index === -1) {
    return [{ role: "system", content: instruction.trim() }, ...messages];
  }

  return messages.map((m, i) => (i === index ? { ...m, content: m.content + instruction } : m));
}

/**
 * 调用聊天模型并拿回"通过 zod 校验"的 JSON。
 * 处理了：端点不支持某些参数（自动降级）、超时、429/5xx 重试、输出被截断、
 * JSON 解析失败、结构不符。
 */
// 统一的模型 JSON 调用入口：尝试请求、解析输出并用 schema 做最终校验。
export async function chatJSON<T extends z.ZodType>({
  name,
  schema,
  messages,
  temperature = 0.2,
  maxTokens = 4096,
  attempts = 3,
  model = CHAT_MODEL,
  timeoutMs = 90_000,
}: ChatJSONOptions<T>): Promise<z.infer<T>> {
  // API key 只在服务端读取，不能作为公开环境变量暴露给浏览器。
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  if (!model) {
    throw new Error("CHAT_MODEL is not set");
  }

  // zod 自动生成 JSON schema，省得手写两份
  const jsonSchema = z.toJSONSchema(schema);
  delete jsonSchema.$schema;

  let modeIndex = MODES.indexOf(modeCache.get(model) ?? "json_schema");
  let lastError: unknown = null;

  // 最多进行 attempts 次请求；不支持某种参数时会在循环中降级模式。
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const mode = MODES[modeIndex];

    try {
      const body: Record<string, unknown> = {
        model,
        temperature,
        max_tokens: maxTokens,
        messages: mode === "json_schema" ? messages : withSchemaInstruction(messages, jsonSchema),
      };

      const reasoning = modelsWithoutReasoning.has(model) ? undefined : reasoningParam();

      if (reasoning) {
        body.reasoning = reasoning;
      }

      if (mode === "json_schema") {
        body.response_format = {
          type: "json_schema",
          json_schema: { name, strict: true, schema: jsonSchema },
        };
        // 只路由到真正支持这些参数的端点，避免参数被悄悄忽略
        body.provider = { require_parameters: true };
      } else if (mode === "json_object") {
        body.response_format = { type: "json_object" };
        body.provider = { require_parameters: true };
      }

      // 发送 OpenRouter chat completion 请求，AbortSignal 控制单次请求超时。
      const response = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const errorText = await response.text();
        const error = new Error(`LLM API error ${response.status}: ${errorText.slice(0, 300)}`);

        // 404 "No endpoints found"：端点不支持当前请求里的某个参数。
        // 先去掉 reasoning 参数再试；还不行就降一档输出方式。两者都不消耗重试次数。
        if (response.status === 404 && errorText.includes("No endpoints found") && reasoning) {
          modelsWithoutReasoning.add(model);
          console.warn(`[chatJSON:${name}] ${model} does not accept the reasoning parameter, retrying without it.`);
          attempt--;
          continue;
        }

        if (
          response.status === 404 &&
          errorText.includes("No endpoints found") &&
          modeIndex < MODES.length - 1
        ) {
          modeIndex++;
          modeCache.set(model, MODES[modeIndex]);
          console.warn(
            `[chatJSON:${name}] ${model} does not support "${mode}", falling back to "${MODES[modeIndex]}".`
          );
          attempt--;
          continue;
        }

        // 429 / 5xx 值得重试，其它（如 400、401）重试没有意义
        if (response.status === 429 || response.status >= 500) {
          lastError = error;
          await sleep(1000 * 2 ** (attempt - 1));
          continue;
        }

        throw Object.assign(error, { fatal: true });
      }

      // 读取模型响应，取第一候选答案。
      const data = await response.json();
      const choice = data?.choices?.[0];

      if (choice?.finish_reason === "length") {
        throw new Error("LLM output was truncated (max_tokens reached).");
      }

      const raw = choice?.message?.content;

      // 推理模型有时把 token 都花在"思考"上，正文为空
      if (raw === null || raw === undefined || raw === "") {
        throw new Error(
          `LLM returned empty content (finish_reason=${choice?.finish_reason ?? "unknown"}, ` +
            `has_reasoning=${Boolean(choice?.message?.reasoning)}).`
        );
      }

      // 有些 endpoint 返回文本，有些可能直接返回对象，因此分别处理。
      const parsedJson = typeof raw === "string" ? extractJSON(raw) : raw;

      // safeParse 不会直接抛 Zod 异常，可将结构错误转成可读诊断信息。
      const result = schema.safeParse(parsedJson);

      if (!result.success) {
        throw new Error(`LLM output failed validation: ${result.error.message.slice(0, 300)}`);
      }

      return result.data;
    } catch (error) {
      if ((error as { fatal?: boolean })?.fatal) {
        throw error;
      }

      lastError = error;
      console.warn(`[chatJSON:${name}] attempt ${attempt}/${attempts} failed: ${errorMessage(error)}`);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("LLM request failed.");
}
