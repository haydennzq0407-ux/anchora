// num is null for sources without pages (for example Word documents)
export type PageText = { num: number | null; text: string };
export type TextChunk = { content: string; pageNumber: number | null };

type Unit = { text: string; page: number | null };

// Intl.Segmenter 按"句子"切分，对英文和中文都有效，不需要额外依赖。
const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });

/**
 * 把 PDF 每一页的文字切成 chunk：
 * - 在句子边界切，不会切在单词中间
 * - 跨页合并，所以幻灯片这类"每页很短"的文档不会变成一堆碎片
 * - 每个 chunk 记录它开始的页码
 * - 相邻 chunk 重叠最后几句，避免答案刚好被切断
 */
export function buildChunks(
  pages: PageText[],
  maxChars = 1000,
  overlapChars = 150
): TextChunk[] {
  // 1. 把所有页拆成"句子单位"，并记住每句来自哪一页
  const units: Unit[] = [];

  for (const page of pages) {
    const clean = page.text.replace(/\s+/g, " ").trim();
    if (!clean) continue;

    for (const { segment } of segmenter.segment(clean)) {
      const text = segment.trim();
      if (!text) continue;

      // 极少数超长"句子"（没有标点的大段文字）按 maxChars 硬切
      for (let i = 0; i < text.length; i += maxChars) {
        units.push({ text: text.slice(i, i + maxChars), page: page.num });
      }
    }
  }

  // 2. 把句子装进 chunk，装满就开新的一块
  const chunks: TextChunk[] = [];
  let current: Unit[] = [];
  let size = 0;

  for (const unit of units) {
    if (current.length > 0 && size + unit.text.length + 1 > maxChars) {
      chunks.push({
        content: current.map((u) => u.text).join(" "),
        pageNumber: current[0].page,
      });

      // 保留上一块末尾的几句作为重叠
      const tail: Unit[] = [];
      let tailSize = 0;

      for (let i = current.length - 1; i >= 0; i--) {
        if (tailSize + current[i].text.length + 1 > overlapChars) break;
        tail.unshift(current[i]);
        tailSize += current[i].text.length + 1;
      }

      current = tail;
      size = tailSize;
    }

    current.push(unit);
    size += unit.text.length + 1;
  }

  if (current.length > 0) {
    chunks.push({
      content: current.map((u) => u.text).join(" "),
      pageNumber: current[0].page,
    });
  }

  return chunks;
}
