import mammoth from "mammoth"; // 默认导入Word解析库。
import type { PageText } from "./chunking"; // 仅导入类型；./表示同目录；PageText描述页文本结构。

/**
 * 提取 Word (.docx) 文档的纯文本。
 * Word 文档没有固定的页码（页数取决于字体、页边距和打印设置），所以整份文档作为
 * 一段连续文字返回，页码为 null；没有可读文字时返回空数组。
 * 表格里的文字会被提取，图片、页眉页脚不会。
 */
export async function extractDocxPages(buffer: Buffer): Promise<PageText[]> { // async=异步函数；buffer参数是文件内容；:后标注Promise结果类型；[]表示数组。
  const result = await mammoth.extractRawText({ buffer }); // await等待解析完成；.调用方法；对象属性简写{buffer}等同buffer: buffer。
  const text = result.value.trim(); // 取提取结果的value文本；trim去掉首尾空白。

  return text ? [{ num: null, text }] : []; // ? :条件表达式；有文字返回一个对象数组；null表示无页码；简写text属性；否则返回空数组。
} // }结束函数。
