// Zod schema 同时用于生成 JSON Schema 和校验模型返回结果。
import { z } from "zod"; // 导入Zod库；用于描述和验证模型输出结构。

const CHAT_URL = "https://openrouter.ai/api/v1/chat/completions"; // 聊天补全API端点常量。

// 在 .env.local 里设置 CHAT_MODEL 即可更换模型，不用改代码
// 默认聊天模型来自环境变量；调用方可传 model 覆盖它。
export const CHAT_MODEL = process.env.CHAT_MODEL; // 导出环境变量中的默认模型名。

type Message = { role: "system" | "user"; content: string }; // 消息类型；role是两种字面量之一；content是正文。

// chatJSON 的泛型参数 T 让返回值类型与传入的 Zod schema 相对应。
type ChatJSONOptions<T extends z.ZodType> = { // 泛型配置；T必须是Zod schema类型。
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
type Mode = "json_schema" | "json_object" | "prompt"; // 三种结构化输出模式的联合类型。
const MODES: Mode[] = ["json_schema", "json_object", "prompt"]; // 按严格到宽松顺序尝试。

// 记住每个模型能用哪一档，避免之后每次都先失败一次
// 模型名称 -> 已知可用的 JSON 输出模式，减少重复失败请求。
const modeCache = new Map<string, Mode>(); // Map记录模型名对应的已知可用模式。

// Error 对象取 message，其余未知类型转成字符串用于日志。
function errorMessage(error: unknown) { // 把未知异常转换成可打印文字。
  return error instanceof Error ? error.message : String(error); // 三元选择Error.message或通用字符串转换。
}

// 在 .env.local 里用 LLM_REASONING 控制推理模型的"思考"：off | low | medium | high
// 不设置则不发送，保持模型默认行为。
// 把环境配置转成 OpenRouter 可接受的 reasoning 参数；未识别值则不发送。
function reasoningParam(): Record<string, unknown> | undefined { // 返回reasoning配置对象或undefined。
  const setting = process.env.LLM_REASONING?.trim().toLowerCase(); // ?.安全读取；trim去空格；转小写统一配置值。

  if (setting === "off") return { enabled: false }; // off明确关闭推理。
  if (setting === "low" || setting === "medium" || setting === "high") return { effort: setting }; // 允许的等级变成effort设置。

  return undefined;
}

// 记住"不接受 reasoning 参数"的模型，之后不再发送
const modelsWithoutReasoning = new Set<string>(); // 保存不支持reasoning参数的模型名。

// 指数退避重试前的异步等待。
function sleep(ms: number) { // 异步等待指定毫秒。
  return new Promise((resolve) => setTimeout(resolve, ms)); // Promise包装定时器；resolve完成等待。
}

// 把输出里的 JSON 找出来：先去掉 ```json 包裹，不行再截取第一个 { 到最后一个 }
// 从模型文本中解析 JSON；模型有时会把 JSON 放在 Markdown 围栏里。
function extractJSON(text: string): unknown { // 从模型字符串中解析JSON；结果类型未知，稍后交给schema校验。
  const stripped = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""); // 去首尾空格和可选Markdown代码围栏；正则^/$指文本首尾。

  try {
    return JSON.parse(stripped); // 优先解析完整清理后的字符串。
  } catch { // 完整解析失败时尝试截取大括号内容。
    const start = stripped.indexOf("{"); // 找第一个左大括号位置。
    const end = stripped.lastIndexOf("}"); // 找最后一个右大括号位置。

    if (start !== -1 && end > start) { // -1表示没找到；要求闭合括号在起点之后。
      return JSON.parse(stripped.slice(start, end + 1)); // slice截取JSON片段；右端索引不包含，因此+1。
    }

    throw new Error("No JSON object found in the model output.");
  }
}

// 非 json_schema 模式下，把 schema 写进系统提示词
// 对不支持结构化输出的模型，把 JSON Schema 作为普通提示附加进去。
function withSchemaInstruction(messages: Message[], jsonSchema: unknown): Message[] { // 返回附带schema文字说明的新消息数组。
  const instruction =
    "\n\nReturn ONLY a JSON object, with no markdown and no commentary, " +
    "that matches this JSON schema:\n" +
    JSON.stringify(jsonSchema);

  const index = messages.findIndex((m) => m.role === "system"); // 查找system消息索引。

  if (index === -1) { // 没有system消息时插入一条新的。
    return [{ role: "system", content: instruction.trim() }, ...messages]; // ...展开原消息追加到新数组。
  }

  return messages.map((m, i) => (i === index ? { ...m, content: m.content + instruction } : m)); // map复制列表；只对命中索引的消息展开并追加指令。
}

/**
 * 调用聊天模型并拿回"通过 zod 校验"的 JSON。
 * 处理了：端点不支持某些参数（自动降级）、超时、429/5xx 重试、输出被截断、
 * JSON 解析失败、结构不符。
 */
// 统一的模型 JSON 调用入口：尝试请求、解析输出并用 schema 做最终校验。
export async function chatJSON<T extends z.ZodType>({ // 泛型异步函数；输出类型由输入Zod schema推导。
  name,
  schema,
  messages,
  temperature = 0.2,
  maxTokens = 4096,
  attempts = 3,
  model = CHAT_MODEL,
  timeoutMs = 90_000,
}: ChatJSONOptions<T>): Promise<z.infer<T>> { // 解构配置参数；返回Promise中的类型由z.infer提取。
  // API key 只在服务端读取，不能作为公开环境变量暴露给浏览器。
  const apiKey = process.env.OPENROUTER_API_KEY; // 读取仅服务端可用的密钥。

  if (!apiKey) { // 未配置密钥时立即报错。
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  if (!model) { // 未配置模型时立即报错。
    throw new Error("CHAT_MODEL is not set");
  }

  // zod 自动生成 JSON schema，省得手写两份
  const jsonSchema = z.toJSONSchema(schema); // 将Zod schema转换成标准JSON Schema对象。
  delete jsonSchema.$schema; // 删除元数据字段，避免部分API端点不接受。

  let modeIndex = MODES.indexOf(modeCache.get(model) ?? "json_schema"); // 优先使用缓存模式，否则从最严格模式开始。
  let lastError: unknown = null; // 保存最近一次失败原因供循环末尾抛出。

  // 最多进行 attempts 次请求；不支持某种参数时会在循环中降级模式。
  for (let attempt = 1; attempt <= attempts; attempt++) { // 按配置次数循环请求；attempt从1计数。
    const mode = MODES[modeIndex]; // 当前JSON输出模式。

    try {
      const body: Record<string, unknown> = { // 请求体是键值均灵活的对象类型。
        model,
        temperature,
        max_tokens: maxTokens,
        messages: mode === "json_schema" ? messages : withSchemaInstruction(messages, jsonSchema), // 严格模式传schema参数；其他模式把规则写入消息。
      };

      const reasoning = modelsWithoutReasoning.has(model) ? undefined : reasoningParam(); // 缓存为不支持时跳过reasoning设置。

      if (reasoning) { // 配置存在时才加入请求体。
        body.reasoning = reasoning; // 设置模型推理参数。
      }

      if (mode === "json_schema") { // 最严格模式要求服务端匹配schema。
        body.response_format = {
          type: "json_schema",
          json_schema: { name, strict: true, schema: jsonSchema },
        };
        // 只路由到真正支持这些参数的端点，避免参数被悄悄忽略
        body.provider = { require_parameters: true };
      } else if (mode === "json_object") { // 次严格模式只要求返回合法JSON对象。
        body.response_format = { type: "json_object" };
        body.provider = { require_parameters: true };
      }

      // 发送 OpenRouter chat completion 请求，AbortSignal 控制单次请求超时。
      const response = await fetch(CHAT_URL, { // 向聊天API发送请求并等待响应。
        method: "POST", // 使用POST提交JSON。
        headers: {
          "Content-Type": "application/json", // 声明请求体为JSON。
          Authorization: `Bearer ${apiKey}`, // Bearer认证头中插入API密钥。
        },
        body: JSON.stringify(body), // 将请求对象序列化。
        signal: AbortSignal.timeout(timeoutMs), // 超过timeoutMs自动中止请求。
      });

      if (!response.ok) { // 非2xx状态进入错误处理。
        const errorText = await response.text();
        const error = new Error(`LLM API error ${response.status}: ${errorText.slice(0, 300)}`);

        // 404 "No endpoints found"：端点不支持当前请求里的某个参数。
        // 先去掉 reasoning 参数再试；还不行就降一档输出方式。两者都不消耗重试次数。
        if (response.status === 404 && errorText.includes("No endpoints found") && reasoning) { // 端点拒绝reasoning参数时禁用并重试。
          modelsWithoutReasoning.add(model);
          console.warn(`[chatJSON:${name}] ${model} does not accept the reasoning parameter, retrying without it.`);
          attempt--;
          continue;
        }

        if ( // 多行条件判断是否应降级输出模式。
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
        if (response.status === 429 || response.status >= 500) { // 限流或服务器错误适合重试。
          lastError = error;
          await sleep(1000 * 2 ** (attempt - 1)); // 指数退避；2 ** n表示2的n次方。
          continue;
        }

        throw Object.assign(error, { fatal: true });
      }

      // 读取模型响应，取第一候选答案。
      const data = await response.json(); // 把响应体解析为JSON。
      const choice = data?.choices?.[0]; // ?.安全访问choices，再取第一个候选答案。

      if (choice?.finish_reason === "length") { // length表示输出因token上限被截断。
        throw new Error("LLM output was truncated (max_tokens reached).");
      }

      const raw = choice?.message?.content; // 安全读取第一候选的正文。

      // 推理模型有时把 token 都花在"思考"上，正文为空
      if (raw === null || raw === undefined || raw === "") { // 任一空值情况都视作模型没有输出正文。
        throw new Error(
          `LLM returned empty content (finish_reason=${choice?.finish_reason ?? "unknown"}, ` +
            `has_reasoning=${Boolean(choice?.message?.reasoning)}).`
        );
      }

      // 有些 endpoint 返回文本，有些可能直接返回对象，因此分别处理。
      const parsedJson = typeof raw === "string" ? extractJSON(raw) : raw; // 字符串先解析；本来就是对象则直接用。

      // safeParse 不会直接抛 Zod 异常，可将结构错误转成可读诊断信息。
      const result = schema.safeParse(parsedJson); // 安全校验，不因结构错误直接抛Zod异常。

      if (!result.success) { // success=false表示返回结构未通过schema。
        throw new Error(`LLM output failed validation: ${result.error.message.slice(0, 300)}`);
      }

      return result.data; // 返回校验后的强类型数据。
    } catch (error) { // 捕获请求、解析、schema等环节错误。
      if ((error as { fatal?: boolean })?.fatal) { // 类型断言后安全检查fatal标记；不可重试错误直接抛出。
        throw error;
      }

      lastError = error; // 记住本次异常。
      console.warn(`[chatJSON:${name}] attempt ${attempt}/${attempts} failed: ${errorMessage(error)}`);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("LLM request failed."); // 最终抛出最后错误；若不是Error则创建兜底错误。
}
