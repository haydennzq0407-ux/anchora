import mammoth from "mammoth";
import type { PageText } from "./chunking";

/**
 * 提取 Word (.docx) 文档的纯文本。
 * Word 文档没有固定的页码（页数取决于字体、页边距和打印设置），所以整份文档作为
 * 一段连续文字返回，页码为 null；没有可读文字时返回空数组。
 * 表格里的文字会被提取，图片、页眉页脚不会。
 */
export async function extractDocxPages(buffer: Buffer): Promise<PageText[]> {
  const result = await mammoth.extractRawText({ buffer });
  const text = result.value.trim();

  return text ? [{ num: null, text }] : [];
}
