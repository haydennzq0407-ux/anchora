const OPENROUTER_EMBEDDINGS_URL = "https://openrouter.ai/api/v1/embeddings";

const EMBEDDING_MODEL =
  process.env.EMBEDDING_MODEL ?? "nvidia/nemotron-3-embed-1b:free";

const MAX_RETRIES = 3;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 一次请求生成多段文字的 embedding（返回顺序与输入顺序一致）。
 * 遇到 429（限流）或 5xx 会自动退避重试。
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  if (texts.length === 0) {
    return [];
  }

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const response = await fetch(OPENROUTER_EMBEDDINGS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts }),
      signal: AbortSignal.timeout(60_000),
    });

    if (response.ok) {
      const data = await response.json();
      const items = data?.data;

      if (!Array.isArray(items) || items.length !== texts.length) {
        throw new Error("Embedding response size does not match the input.");
      }

      return [...items]
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
        .map((item) => item.embedding as number[]);
    }

    const retryable = response.status === 429 || response.status >= 500;

    if (!retryable || attempt === MAX_RETRIES) {
      const errorText = await response.text();
      throw new Error(`OpenRouter API error: ${response.status} ${errorText}`);
    }

    // 1 秒、2 秒、4 秒……逐次等待
    await sleep(1000 * 2 ** attempt);
  }

  throw new Error("Embedding request failed.");
}

// 搜索时只有一段文字，沿用原来的调用方式
export async function generateEmbedding(text: string): Promise<number[]> {
  const [embedding] = await generateEmbeddings([text]);
  return embedding;
}
