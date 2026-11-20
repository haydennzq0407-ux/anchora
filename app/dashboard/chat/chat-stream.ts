import type { CardData } from "@/lib/chat";
import type { Source, Stage } from "./types";

/** /api/chat 以逐行 JSON（NDJSON）流式返回这些事件 */
export type ChatEvent = {
  type: string;
  stage?: Stage;
  basis?: "previous_answer";
  card?: CardData;
  sources?: Source[];
  text?: string;
  message?: string;
};

/**
 * 读取 NDJSON 响应流，每解析出一个事件就调用 onEvent。
 * onEvent 返回 false 表示不再需要后续事件（例如用户已经离开），读取随即结束。
 * 返回 true 表示流正常读到结束，false 表示被 onEvent 中止。
 */
export async function readChatStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatEvent) => boolean | void
): Promise<boolean> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) return true;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) continue;

      let event: ChatEvent;
      try {
        event = JSON.parse(line);
      } catch {
        continue;
      }

      if (onEvent(event) === false) return false;
    }
  }
}
