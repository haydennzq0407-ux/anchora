import type { CardData } from "@/lib/chat"; // 仅导入聊天卡片类型。
import type { Source, Stage } from "./types"; // 仅导入来源和阶段类型。

/** /api/chat 以逐行 JSON（NDJSON）流式返回这些事件 */
export type ChatEvent = { // NDJSON流事件的字段结构。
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
export async function readChatStream( // 导出异步读取函数；每个事件交给回调。
  body: ReadableStream<Uint8Array>, // 字节流；泛型表明每块为无符号8位整数数组。
  onEvent: (event: ChatEvent) => boolean | void // 回调接收事件；返回false可停止。
): Promise<boolean> { // 异步结果为布尔值，表示正常结束或中止。
  const reader = body.getReader(); // 获取流读取器。
  const decoder = new TextDecoder(); // 字节解码为文字。
  let buffer = ""; // 暂存还未组成完整行的内容。

  while (true) { // 持续读取直到流关闭或被回调中止。
    const { done, value } = await reader.read(); // 等待下一块并解构结束标志和数据。
    if (done) return true; // 流正常结束时返回true。

    buffer += decoder.decode(value, { stream: true }); // 流式解码并追加到缓存。
    const lines = buffer.split("\n"); // 按换行拆成NDJSON行。
    buffer = lines.pop() ?? ""; // 最后一段可能未完整，留到下一块。

    for (const line of lines) { // 遍历本次完整行。
      if (!line.trim()) continue; // 空行跳过。

      let event: ChatEvent; // 声明待解析事件变量。
      try { // 尝试JSON反序列化。
        event = JSON.parse(line); // 将单行JSON转为对象。
      } catch { // 格式错误时忽略当前行。
        continue; // 继续读下一条。
      }

      if (onEvent(event) === false) return false; // 回调返回false则停止并返回false。
    }
  }
}
