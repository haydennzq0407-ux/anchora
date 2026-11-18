// num is null for sources without pages (for example Word documents)
export type PageText = { num: number | null; text: string }; // 页面文本类型；|表示联合类型；null表示未知页码。
export type TextChunk = { content: string; pageNumber: number | null }; // 分块类型；content=文本；pageNumber=起始页码。

type Unit = { text: string; page: number | null }; // 内部句子单位：文字及来源页。

// Intl.Segmenter 按"句子"切分，对英文和中文都有效，不需要额外依赖。
const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" }); // Intl.Segmenter=内置分段器；undefined使用默认语言；选项指定按句子分段。

/**
 * 把 PDF 每一页的文字切成 chunk：
 * - 在句子边界切，不会切在单词中间
 * - 跨页合并，所以幻灯片这类"每页很短"的文档不会变成一堆碎片
 * - 每个 chunk 记录它开始的页码
 * - 相邻 chunk 重叠最后几句，避免答案刚好被切断
 */
export function buildChunks(
  pages: PageText[], // 输入页面数组；[]表示数组类型。
  maxChars = 1000, // 每块最大字符数；=提供默认值。
  overlapChars = 150 // 相邻块重复的字符目标数。
): TextChunk[] { // )结束参数；:标注返回TextChunk数组；{开始函数体。
  // 1. 把所有页拆成"句子单位"，并记住每句来自哪一页
  const units: Unit[] = []; // 创建空的Unit数组；const绑定数组变量。

  for (const page of pages) { // for...of逐页循环；const声明当前页。
    const clean = page.text.replace(/\s+/g, " ").trim(); // replace正则空白序列为单空格；g表示全部匹配；trim去首尾空白。
    if (!clean) continue; // if判断空字符串；!表示取反；continue跳过本次循环。

    for (const { segment } of segmenter.segment(clean)) { // segmenter.segment切句；解构取得segment字段。
      const text = segment.trim(); // 清理当前句两端空白。
      if (!text) continue; // 空句不处理。

      // 极少数超长"句子"（没有标点的大段文字）按 maxChars 硬切
      for (let i = 0; i < text.length; i += maxChars) { // let允许更新索引；从0起；<表示未到文本末尾；+=每次增加块大小。
        units.push({ text: text.slice(i, i + maxChars), page: page.num }); // slice取子串；对象保存文字和页码；push加入数组。
      }
    }
  }

  // 2. 把句子装进 chunk，装满就开新的一块
  const chunks: TextChunk[] = []; // 最终分块列表。
  let current: Unit[] = []; // 当前正在累积的句子；let表示后面会重新赋值。
  let size = 0; // 当前块的字符计数。

  for (const unit of units) { // 逐句尝试加入当前块。
    if (current.length > 0 && size + unit.text.length + 1 > maxChars) { // &&要求两条件皆真；+计长度和空格；>判断超限。
      chunks.push({
        content: current.map((u) => u.text).join(" "), // map取每句文字；join用空格连接。
        pageNumber: current[0].page, // 取首句页码作为这块的起始页。
      });

      // 保留上一块末尾的几句作为重叠
      const tail: Unit[] = []; // 保存上一块末尾句子以形成重叠。
      let tailSize = 0; // 追踪重叠字符数。

      for (let i = current.length - 1; i >= 0; i--) { // 从末尾倒着遍历；>=包含0；i--每轮减一。
        if (tailSize + current[i].text.length + 1 > overlapChars) break; // 超过重叠上限就停止；break退出循环。
        tail.unshift(current[i]); // unshift插到数组开头，恢复原句序。
        tailSize += current[i].text.length + 1; // +=累计句长和一个空格。
      }

      current = tail; // 新块从重叠句开始。
      size = tailSize; // 更新当前字符数。
    }

    current.push(unit); // 将当前句加入块尾。
    size += unit.text.length + 1; // 累加句长及分隔空格。
  }

  if (current.length > 0) { // 最后还有内容时也生成一块。
    chunks.push({
      content: current.map((u) => u.text).join(" "), // 转成空格分隔的文本。
      pageNumber: current[0].page, // 记录首句页码。
    });
  }

  return chunks; // 返回所有文字块。
} // 结束函数。
