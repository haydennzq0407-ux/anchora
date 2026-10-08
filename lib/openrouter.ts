const OPENROUTER_API_URL =
  "https://openrouter.ai/api/v1/embeddings";

const EMBEDDING_MODEL =
  "liquid/lfm-2.5-embedding-350m:free";

export async function generateEmbedding(text: string) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  const response = await fetch(OPENROUTER_API_URL, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },

    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      input: text,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();

    throw new Error(
      `OpenRouter API error: ${response.status} ${errorText}`
    );
  }

  const data = await response.json();

  return data.data[0].embedding;
}