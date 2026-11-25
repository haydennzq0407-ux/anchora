// OpenRouter 的 embeddings API 地址。
const OPENROUTER_EMBEDDINGS_URL = "https://openrouter.ai/api/v1/embeddings"; // const常量；全大写命名；URL为API端点字符串。

// 可用 EMBEDDING_MODEL 环境变量覆盖；默认使用 OpenRouter 当前可用的 Nemotron 3.5 Embed。
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL;

const MAX_RETRIES = 3; // 最多额外重试次数；数值3。

// NVIDIA embedding 偶尔需要接近 50 秒；给单次请求最多 60 秒。
const REQUEST_TIMEOUT_MS = 300_000;

function sleep(ms: number) { // 声明等待函数；ms=毫秒；{}是函数体。
  return new Promise((resolve) => setTimeout(resolve, ms)); // Promise表示异步结果；=>定义回调；setTimeout在ms后完成。
}

/**
 * 一次请求生成多段文字的 embedding（返回顺序与输入顺序一致）。
 * 遇到 429（限流）或 5xx 会自动退避重试。
 */
// 批量生成文本向量，并保持返回数组与输入数组同序。
export async function generateEmbeddings(texts: string[]): Promise<number[][]> { // 导出异步批量函数；输入字符串数组；返回Promise包裹的二维数字数组。
  const apiKey = process.env.OPENROUTER_API_KEY; // 从服务端环境变量取API密钥。

  if (!apiKey) { // !取反；没有密钥时进入条件体。
    throw new Error("OPENROUTER_API_KEY is not set"); // throw抛错；new Error创建错误对象。
  }

  if (texts.length === 0) { // length读取数组长度；===严格比较；空数组无需请求。
    return []; // 直接返回空结果。
  }

  // attempt 从 0 开始，因此总请求次数是 1 次初始调用加最多 MAX_RETRIES 次重试。
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) { // 从第0次尝试到最多重试次数；<=包含上限；++每轮加一。
    let response: Response;

    try {
      response = await fetch(OPENROUTER_EMBEDDINGS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      // 超时不再重试：重复等待会让整份文档处理更容易撞上 Vercel 函数时限。
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        throw new Error(`Embedding request timed out after ${REQUEST_TIMEOUT_MS}ms`);
      }

      // 网络中断：退避重试，次数用完才抛出。
      if (attempt === MAX_RETRIES) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`Embedding request failed after ${attempt + 1} attempts: ${reason}`);
      }

      await sleep(1000 * 2 ** attempt);
      continue;
    }

    if (response.ok) { // ok表示HTTP成功状态。
      const data = await response.json(); // 解析JSON响应体。
      const items = data?.data; // ?.安全访问data字段；前项为空时不报错。

      if (!Array.isArray(items) || items.length !== texts.length) { // !Array.isArray检查非数组；||表示任一条件成立；!==严格不等。
        throw new Error("Embedding response size does not match the input.");
      }

      // API 可能不按输入顺序返回，先按 index 排序再只取 embedding 向量。
      return [...items] // ...展开数组复制一份，避免排序修改原数组。
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0)) // sort按index排序；??仅在null/undefined时用0；减法比较大小。
        .map((item) => item.embedding as number[]); // map提取每项embedding；as number[]声明其类型。
    }

    const retryable = response.status === 429 || response.status >= 500; // 429限流或>=500服务器错误可重试；||是或。

    if (!retryable || attempt === MAX_RETRIES) { // 不可重试或已经到上限时停止。
      const errorText = await response.text(); // 读取错误正文文本。
      throw new Error(`OpenRouter API error: ${response.status} ${errorText}`); // 模板字符串拼接状态码和错误内容后抛出。
    }

    // 1 秒、2 秒、4 秒……逐次等待
    await sleep(1000 * 2 ** attempt); // 指数退避：1000毫秒乘以2的attempt次方。
  }

  throw new Error("Embedding request failed."); // 循环结束仍未成功时抛出兜底错误。
}

// 搜索时只有一段文字，沿用原来的调用方式
// 单条文本的便捷封装，复用批量接口保证逻辑一致。
export async function generateEmbedding(text: string): Promise<number[]> { // 单条便捷函数；输入string；返回一个向量。
  const [embedding] = await generateEmbeddings([text]); // []解构取第一个向量；[text]把单条输入包装成数组。
  return embedding; // 返回该向量。
} // 结束函数。
