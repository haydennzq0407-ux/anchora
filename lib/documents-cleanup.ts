import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 上传失败时不在后端留下任何东西：
 *   - discardDocument：彻底删除一份文档（chunks、topics、Storage 文件、文档记录）
 *   - sweepUnfinished：兜底清扫。浏览器关掉、断网、函数被强制终止时，服务器没机会自己清理，
 *     下次用户打开页面时，把遗留的未完成文档和没有记录的孤儿文件删掉。
 *
 * 已经处理成功（processed）的文档永远不会被这里删除。
 */

type Db = Pick<SupabaseClient, "from" | "storage">;

export const BUCKET = "study-documents";

// 宽限时间：正在进行中的上传不应被误清理
const UPLOADED_GRACE_MS = 2 * 60_000; // 文件已上传、还没开始处理
const PROCESSING_GRACE_MS = 10 * 60_000; // 处理最长 60 秒，超过 10 分钟一定是死掉的
const ORPHAN_GRACE_MS = 10 * 60_000; // Storage 里有文件、数据库里没有记录
const MAX_SWEEP = 50; // 一次最多清理多少份文档

export type DocumentRef = { id: string; storage_path: string };
export type DocumentRow = DocumentRef & { processing_status: string; created_at: string };

const describe = (error: unknown) => (error instanceof Error ? error.message : JSON.stringify(error));

/**
 * 彻底删除一份文档。顺序：chunks → topics → Storage 文件 → 文档记录。
 * 文件没删成功时保留文档记录，这样清扫以后还能找到它再试。
 * 返回 true 表示全部删干净了。从不抛错。
 */
export async function discardDocument(db: Db, userId: string, doc: DocumentRef): Promise<boolean> {
  try {
    const { error: chunksError } = await db.from("document_chunks").delete().eq("document_id", doc.id);
    if (chunksError) throw chunksError;

    const { error: topicsError } = await db.from("topics").delete().eq("document_id", doc.id);
    if (topicsError) throw topicsError;

    // 删除不存在的文件不算错误，所以重复调用是安全的
    const { error: fileError } = await db.storage.from(BUCKET).remove([doc.storage_path]);
    if (fileError) throw fileError;

    const { error: rowError } = await db.from("documents").delete().eq("id", doc.id).eq("user_id", userId);
    if (rowError) throw rowError;

    return true;
  } catch (error) {
    console.error(`[cleanup] could not fully remove document ${doc.id}:`, describe(error));
    return false;
  }
}

/** 这份文档是不是“没做完且已经没人在处理”的残留 */
export function isStaleUnfinished(doc: DocumentRow, now = Date.now()): boolean {
  const age = now - Date.parse(doc.created_at);

  switch (doc.processing_status) {
    case "failed":
      return true; // 失败是最终状态，没人会再处理它
    case "uploaded":
      return age > UPLOADED_GRACE_MS;
    case "processing":
      return age > PROCESSING_GRACE_MS;
    default:
      return false; // processed 和未知状态都不动
  }
}

/** Storage 里存在、但数据库里没有任何记录指向它的文件（只算超过宽限时间的） */
export function findOrphanFiles(
  files: { name: string; id?: string | null; created_at?: string | null }[],
  docs: { storage_path: string }[],
  userId: string,
  now = Date.now()
): string[] {
  const known = new Set(docs.map((d) => d.storage_path));

  return files
    .filter((f) => f.id && f.created_at && now - Date.parse(f.created_at) > ORPHAN_GRACE_MS)
    .map((f) => `${userId}/${f.name}`)
    .filter((path) => !known.has(path));
}

/** 清扫当前用户遗留的未完成文档和孤儿文件。从不抛错。 */
export async function sweepUnfinished(db: Db, userId: string): Promise<{ documents: number; files: number }> {
  const result = { documents: 0, files: 0 };

  try {
    const { data: rows, error } = await db
      .from("documents")
      .select("id, storage_path, processing_status, created_at")
      .eq("user_id", userId);

    if (error || !rows) {
      console.error("[cleanup] cannot list documents:", error?.message);
      return result;
    }

    const docs = rows as DocumentRow[];

    for (const doc of docs.filter((d) => isStaleUnfinished(d)).slice(0, MAX_SWEEP)) {
      if (await discardDocument(db, userId, doc)) result.documents++;
    }

    const { data: listed, error: listError } = await db.storage.from(BUCKET).list(userId, { limit: 1000 });

    if (listError || !listed) {
      console.error("[cleanup] cannot list storage files:", listError?.message);
      return result;
    }

    const orphans = findOrphanFiles(listed, docs, userId);

    if (orphans.length > 0) {
      const { error: removeError } = await db.storage.from(BUCKET).remove(orphans);

      if (removeError) {
        console.error("[cleanup] cannot remove orphan files:", removeError.message);
      } else {
        result.files = orphans.length;
      }
    }
  } catch (error) {
    console.error("[cleanup] sweep failed:", describe(error));
  }

  return result;
}
