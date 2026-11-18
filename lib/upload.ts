import type { createClient } from "@/lib/supabase/client"; // 仅导入工厂函数类型；@/指项目根目录别名。

type Supabase = ReturnType<typeof createClient>; // ReturnType提取createClient函数的返回值类型。

const BUCKET = "study-documents"; // 文件存储桶名称。

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// 文件选择框接受的类型
export const ACCEPTED_FILES = `.pdf,.docx,application/pdf,${DOCX_MIME}`; // 文件选择器的扩展名和MIME白名单；${}插入Word MIME常量。

export type FileKind = "pdf" | "docx"; // 联合类型只允许这两种文件类型。
export type UploadStage = "uploading" | "processing"; // 上传阶段状态的两个可选字符串。

/**
 * 按扩展名判断文件类型，并拒绝 MIME 类型明显对不上的文件。
 * 个别浏览器给 Word 文件报告空的 MIME 类型，所以空类型也接受。
 */
export function getFileKind(file: File): FileKind | null { // 根据浏览器File判断类型；|表示也可能返回null。
  const name = file.name.toLowerCase(); // 取文件名并转小写，忽略扩展名大小写。

  if (name.endsWith(".pdf") && (file.type === "application/pdf" || file.type === "")) { // endsWith检查后缀；&&和括号组合扩展名及MIME判断。
    return "pdf"; // 匹配时返回pdf。
  }

  if (name.endsWith(".docx") && (file.type === DOCX_MIME || file.type === "")) { // DOCX后缀且MIME匹配或未提供MIME。
    return "docx"; // 匹配时返回docx。
  }

  return null; // 均不符合则表示不支持。
}

/** 文件不合格时返回给用户看的原因，合格返回 null */
export function fileProblem(file: File): string | null { // 返回用户可读错误文字；合法时返回null。
  if (getFileKind(file)) return null; // 有类型结果说明文件合法。

  return file.name.toLowerCase().endsWith(".doc") // 三元条件根据旧.doc后缀选择错误提示。
    ? "Older Word files (.doc) are not supported. Please save the file as .docx and upload it again."
    : "Only PDF and Word (.docx) files are allowed.";
}

/** 上传流程中的“可预期错误”，消息可以直接显示给用户 */
export class UploadError extends Error { // 自定义上传错误类，继承原生Error。
  // 为 true 表示文件和文档记录已经建好了，只是处理没完成，可以去文档页面重试
  documentCreated: boolean;
  linkLabel?: string; // ?表示此字段可不提供。

  constructor(message: string, options: { documentCreated?: boolean; linkLabel?: string } = {}) { // constructor构造函数；第二参数是可选设置对象，默认{}。
    super(message); // 调用父类Error构造函数。
    this.documentCreated = options.documentCreated ?? false; // this指当前实例；??缺失时默认false。
    this.linkLabel = options.linkLabel; // 保存可选链接文字。
  }
}

export type UploadResult = { // 上传处理成功后返回的数据类型。
  documentId: string;
  title: string;
  chunkCount: number;
  topicCount: number;
};

/** 请服务器删除这次上传留下的所有东西（已处理成功的文档会被服务器拒绝，不会误删）。失败时静默，兜底清扫会再处理。 */
async function discardOnServer(documentId: string) { // 异步请求服务器清理指定文档。
  try { // 捕获网络层异常。
    await fetch("/api/documents/discard", { // fetch发送请求；await等待完成。
      method: "POST", // 使用POST方法。
      headers: { "Content-Type": "application/json" }, // 请求体采用JSON。
      body: JSON.stringify({ documentId }), // 将文档ID对象序列化为JSON字符串。
    });
  } catch (error) { // 捕获网络清理失败。
    console.error("Could not clean up the failed upload:", error);
  }
}

/**
 * 清扫以前遗留的未完成上传（关掉页面、断网等情况留下的文档记录和孤儿文件）。
 * 在打开聊天页和文档页时调用；失败时静默。
 */
export async function cleanupUnfinishedUploads() { // 导出用于清扫旧上传记录的异步函数。
  try { // 尝试调用清理API。
    await fetch("/api/documents/discard", { // 请求清理端点。
      method: "POST", // POST请求。
      headers: { "Content-Type": "application/json" }, // JSON内容类型。
      body: "{}", // 空JSON对象表示清理当前用户所有遗留项。
    });
  } catch { // 忽略失败，之后再试。
    // 下次打开页面时会再清扫
  }
}

/**
 * 上传文件、建立文档记录，然后立刻处理（解析、切块、topic、embedding）。
 * 只有整个流程都成功，文件和记录才会留在后端；任何一步失败，都会把已经存进去的东西删干净。
 * 失败时抛出 UploadError。
 */
export async function uploadAndProcess(
  supabase: Supabase, // 已创建的Supabase客户端。
  file: File, // 浏览器选中的文件对象。
  onStage?: (stage: UploadStage) => void // 可选回调；接收阶段枚举；返回void。
): Promise<UploadResult> { // 异步返回上传结果。
  const problem = fileProblem(file); // 先校验文件格式。

  if (problem) { // 有错误消息就停止流程。
    throw new UploadError(problem); // 构造并抛出可预期错误。
  }

  const kind = getFileKind(file) as FileKind; // as断言前面已校验，结果必为支持类型。

  onStage?.("uploading"); // ?.仅当回调存在时调用；通知进入上传阶段。

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(); // await取当前用户；解构user和error并重命名。

  if (userError || !user) { // 认证出错或未登录时拒绝上传。
    throw new UploadError("You must be logged in.");
  }

  // 存储路径用随机名：中文或特殊符号的文件名可能被 Storage 拒绝。原文件名保存在数据库里。
  const filePath = `${user.id}/${crypto.randomUUID()}.${kind}`; // 模板字符串组成用户目录、随机UUID及扩展名。

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(filePath, file); // 选桶并上传文件；解构错误字段。

  if (uploadError) { // Storage返回错误时停止。
    throw new UploadError(uploadError.message);
  }

  const title = file.name.replace(/\.(pdf|docx)$/i, ""); // 正则删除末尾.pdf或.docx；i忽略大小写；$表示结尾。

  const { data: document, error: databaseError } = await supabase // 插入数据库文档记录并取回结果。
    .from("documents")
    .insert({ // insert写入一条记录；对象列出数据库字段。
      user_id: user.id,
      title,
      file_name: file.name,
      file_type: kind,
      storage_path: filePath,
      processing_status: "uploaded",
    })
    .select("id") // 只取新记录ID。
    .single(); // 要求返回单条记录。

  if (databaseError || !document) { // 写入失败或没有返回文档时清理刚上传文件。
    console.error(databaseError);

    // 不要在 Storage 里留下没有记录的孤儿文件（这一步也失败的话，之后的清扫会处理）
    try { // 尝试删除没有数据库记录的孤儿文件。
      await supabase.storage.from(BUCKET).remove([filePath]);
    } catch (removeError) { // 捕获并记录补偿删除错误。
      console.error(removeError);
    }

    throw new UploadError("Saving the document information failed, so the file was not saved. Please try again.");
  }

  onStage?.("processing"); // 通知进入文档处理阶段。

  let response: Response; // 声明稍后赋值的HTTP响应。

  try {
    response = await fetch("/api/documents/process", { // 请求服务器解析和处理文档。
      method: "POST", // POST提交处理任务。
      headers: { "Content-Type": "application/json" }, // 请求体格式为JSON。
      body: JSON.stringify({ documentId: document.id }), // 发送新文档ID。
    });
  } catch (error) { // 请求无法完成时进入清理分支。
    console.error(error);
    await discardOnServer(document.id);
    throw new UploadError("Processing could not be completed, so the file was not saved. Please try uploading it again.");
  }

  const result = await response.json().catch(() => null); // 解析JSON；解析失败时catch回退为null。

  if (!response.ok) { // HTTP状态非成功时清理并抛错。
    // 服务器一般已经自己清理过了；再请求一次是为了保险（重复清理是安全的）
    await discardOnServer(document.id);
    throw new UploadError( // 构造上传错误；反引号模板字符串插入服务端消息。
      `${result?.error || "Processing failed."} The file was not saved, so you can try uploading it again.`
    );
  }

  return { // 创建成功结果对象。
    documentId: document.id,
    title,
    chunkCount: Number(result?.chunkCount ?? 0), // ?.安全取属性；??缺失时为0；Number转换数字。
    topicCount: Number(result?.topicCount ?? 0), // 同样读取主题数。
  };
}
