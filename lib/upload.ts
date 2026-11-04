import type { createClient } from "@/lib/supabase/client";

type Supabase = ReturnType<typeof createClient>;

const BUCKET = "study-documents";

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// 文件选择框接受的类型
export const ACCEPTED_FILES = `.pdf,.docx,application/pdf,${DOCX_MIME}`;

export type FileKind = "pdf" | "docx";
export type UploadStage = "uploading" | "processing";

/**
 * 按扩展名判断文件类型，并拒绝 MIME 类型明显对不上的文件。
 * 个别浏览器给 Word 文件报告空的 MIME 类型，所以空类型也接受。
 */
export function getFileKind(file: File): FileKind | null {
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf") && (file.type === "application/pdf" || file.type === "")) {
    return "pdf";
  }

  if (name.endsWith(".docx") && (file.type === DOCX_MIME || file.type === "")) {
    return "docx";
  }

  return null;
}

/** 文件不合格时返回给用户看的原因，合格返回 null */
export function fileProblem(file: File): string | null {
  if (getFileKind(file)) return null;

  return file.name.toLowerCase().endsWith(".doc")
    ? "Older Word files (.doc) are not supported. Please save the file as .docx and upload it again."
    : "Only PDF and Word (.docx) files are allowed.";
}

/** 上传流程中的“可预期错误”，消息可以直接显示给用户 */
export class UploadError extends Error {
  // 为 true 表示文件和文档记录已经建好了，只是处理没完成，可以去文档页面重试
  documentCreated: boolean;
  linkLabel?: string;

  constructor(message: string, options: { documentCreated?: boolean; linkLabel?: string } = {}) {
    super(message);
    this.documentCreated = options.documentCreated ?? false;
    this.linkLabel = options.linkLabel;
  }
}

export type UploadResult = {
  documentId: string;
  title: string;
  chunkCount: number;
  topicCount: number;
};

/**
 * 上传文件、建立文档记录，然后立刻处理（解析、切块、topic、embedding）。
 * 一旦开始就会一直做完，不会停在“文件已上传但没有文档记录”的中间状态。
 * 失败时抛出 UploadError。
 */
export async function uploadAndProcess(
  supabase: Supabase,
  file: File,
  onStage?: (stage: UploadStage) => void
): Promise<UploadResult> {
  const problem = fileProblem(file);

  if (problem) {
    throw new UploadError(problem);
  }

  const kind = getFileKind(file) as FileKind;

  onStage?.("uploading");

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new UploadError("You must be logged in.");
  }

  // 存储路径用随机名：中文或特殊符号的文件名可能被 Storage 拒绝。原文件名保存在数据库里。
  const filePath = `${user.id}/${crypto.randomUUID()}.${kind}`;

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(filePath, file);

  if (uploadError) {
    throw new UploadError(uploadError.message);
  }

  const title = file.name.replace(/\.(pdf|docx)$/i, "");

  const { data: document, error: databaseError } = await supabase
    .from("documents")
    .insert({
      user_id: user.id,
      title,
      file_name: file.name,
      file_type: kind,
      storage_path: filePath,
      processing_status: "uploaded",
    })
    .select("id")
    .single();

  if (databaseError || !document) {
    console.error(databaseError);

    // 不要在 Storage 里留下没有记录的孤儿文件
    await supabase.storage.from(BUCKET).remove([filePath]);

    throw new UploadError(
      "The file was uploaded, but saving the document information failed. Please try again."
    );
  }

  onStage?.("processing");

  const retryHint = { documentCreated: true, linkLabel: "Open documents →" };

  let response: Response;

  try {
    response = await fetch("/api/documents/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId: document.id }),
    });
  } catch (error) {
    console.error(error);
    throw new UploadError(
      "Your file was uploaded, but processing could not be completed. You can retry from the documents page.",
      retryHint
    );
  }

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new UploadError(
      `Your file was uploaded, but processing failed: ${
        result?.error || "unknown error"
      } You can retry from the documents page.`,
      retryHint
    );
  }

  return {
    documentId: document.id,
    title,
    chunkCount: Number(result?.chunkCount ?? 0),
    topicCount: Number(result?.topicCount ?? 0),
  };
}
