// PDF 解析后的单页内容：num 是页码，text 是页面提取出的纯文字。
export type PageText = { num: number; text: string };
// 供向量化/出题使用的文本片段，以及该片段开始所在的页码。
export type TextChunk = { content: string; pageNumber: number };

// 内部单位：句子文字和它原本来自的 PDF 页码。
type Unit = { text: string; page: number };

// Intl.Segmenter 按"句子"切分，对英文和中文都有效，不需要额外依赖。
const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });

/**
 * 把 PDF 每一页的文字切成 chunk：
 * - 在句子边界切，不会切在单词中间
 * - 跨页合并，所以幻灯片这类"每页很短"的文档不会变成一堆碎片
 * - 每个 chunk 记录它开始的页码
 * - 相邻 chunk 重叠最后几句，避免答案刚好被切断
 */
// 将多页文字按句子合并成有长度上限、相邻片段有少量重叠的 chunks。
export function buildChunks(
  pages: PageText[],
  maxChars = 1000,
  overlapChars = 150
): TextChunk[] {
  // 1. 把所有页拆成"句子单位"，并记住每句来自哪一页
  // 先把页面文字全部拆成句子单位，后续再把这些单位装进 chunk。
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
  // current 是正在构建的片段；size 跟踪其估算字符数。
  const chunks: TextChunk[] = [];
  let current: Unit[] = [];
  let size = 0;

  for (const unit of units) {
    if (current.length > 0 && size + unit.text.length + 1 > maxChars) {
      // 当前块已满，先提交它；页码取其中第一句的来源页。
      chunks.push({
        content: current.map((u) => u.text).join(" "),
        pageNumber: current[0].page,
      });

      // 保留上一块末尾的几句作为重叠
      // 收集上一块末尾的句子作为下一块开头，给跨块语义保留上下文。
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

  // 返回按原文顺序排列的所有文字片段。
  return chunks;
}
