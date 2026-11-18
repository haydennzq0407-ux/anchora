import type { SupabaseClient } from "@supabase/supabase-js"; // 仅导入类型；SupabaseClient是数据库SDK客户端类型。

/**
 * 上传失败时不在后端留下任何东西：
 *   - discardDocument：彻底删除一份文档（chunks、topics、Storage 文件、文档记录）
 *   - sweepUnfinished：兜底清扫。浏览器关掉、断网、函数被强制终止时，服务器没机会自己清理，
 *     下次用户打开页面时，把遗留的未完成文档和没有记录的孤儿文件删掉。
 *
 * 已经处理成功（processed）的文档永远不会被这里删除。
 */

type Db = Pick<SupabaseClient, "from" | "storage">; // Pick只保留客户端类型中的from和storage两个属性。

export const BUCKET = "study-documents"; // 导出Storage桶名称常量。

// 宽限时间：正在进行中的上传不应被误清理
const UPLOADED_GRACE_MS = 2 * 60_000; // 上传等待宽限时间；下划线分隔数字；*乘法；单位毫秒。
const PROCESSING_GRACE_MS = 10 * 60_000; // 处理中任务允许等待的最大宽限时间。
const ORPHAN_GRACE_MS = 10 * 60_000; // 孤儿文件的最短保留时间。
const MAX_SWEEP = 50; // 每轮最多清理50份文档。

export type DocumentRef = { id: string; storage_path: string }; // 文档引用类型；id和Storage路径都是字符串。
export type DocumentRow = DocumentRef & { processing_status: string; created_at: string }; // &交叉类型：在引用属性上增加状态和创建时间。

const describe = (error: unknown) => (error instanceof Error ? error.message : JSON.stringify(error)); // 箭头函数；unknown表示未知类型；instanceof判断Error；? :选择消息或JSON文本。

/**
 * 彻底删除一份文档。顺序：chunks → topics → Storage 文件 → 文档记录。
 * 文件没删成功时保留文档记录，这样清扫以后还能找到它再试。
 * 返回 true 表示全部删干净了。从不抛错。
 */
export async function discardDocument(db: Db, userId: string, doc: DocumentRef): Promise<boolean> { // 异步删除函数；参数分别为DB、用户ID、文档；返回布尔Promise。
  try {
    const { error: chunksError } = await db.from("document_chunks").delete().eq("document_id", doc.id); // 解构并重命名error；链式调用删除指定文档的chunks。
    if (chunksError) throw chunksError; // 有错误则抛出，转到catch。

    const { error: topicsError } = await db.from("topics").delete().eq("document_id", doc.id); // 删除关联主题记录。
    if (topicsError) throw topicsError; // 阻止继续删除并报告失败。

    // 删除不存在的文件不算错误，所以重复调用是安全的
    const { error: fileError } = await db.storage.from(BUCKET).remove([doc.storage_path]); // 选定存储桶并删除路径数组中的文件。
    if (fileError) throw fileError; // 删除失败则保留数据库主记录便于重试。

    const { error: rowError } = await db.from("documents").delete().eq("id", doc.id).eq("user_id", userId); // 按文档ID和用户ID双重筛选后删主记录。
    if (rowError) throw rowError; // 检查最后一步错误。

    return true; // 所有删除步骤成功。
  } catch (error) {
    console.error(`[cleanup] could not fully remove document ${doc.id}:`, describe(error)); // 记录文档ID和可读错误内容。
    return false; // 对外不抛错，用false表示未删干净。
  }
}

/** 这份文档是不是“没做完且已经没人在处理”的残留 */
export function isStaleUnfinished(doc: DocumentRow, now = Date.now()): boolean { // 判断残留状态；now默认当前毫秒时间；返回boolean。
  const age = now - Date.parse(doc.created_at); // Date.parse转成毫秒；减法得到记录年龄。

  switch (doc.processing_status) { // 根据状态选择处理分支。
    case "failed":
      return true; // case匹配failed；return直接结束函数。
    case "uploaded":
      return age > UPLOADED_GRACE_MS; // 比较上传记录是否超过宽限时间。
    case "processing":
      return age > PROCESSING_GRACE_MS; // 比较处理中记录是否过期。
    default:
      return false; // default兜底；成功或未知状态都不删除。
  }
}

/** Storage 里存在、但数据库里没有任何记录指向它的文件（只算超过宽限时间的） */
export function findOrphanFiles(
  files: { name: string; id?: string | null; created_at?: string | null }[], // Storage条目数组；?表示字段可省略；|表示联合类型。
  docs: { storage_path: string }[], // 数据库中已知文件路径数组。
  userId: string, // 当前用户ID。
  now = Date.now() // 可注入当前时间，默认系统时间，便于确定宽限逻辑。
): string[] { // 返回孤儿文件路径字符串数组。
  const known = new Set(docs.map((d) => d.storage_path)); // Set存放已知路径；map逐行提取storage_path。

  return files
    .filter((f) => f.id && f.created_at && now - Date.parse(f.created_at) > ORPHAN_GRACE_MS) // filter筛选有效且足够旧的文件；&&要求各条件均真。
    .map((f) => `${userId}/${f.name}`) // 模板字符串构造用户目录/文件名路径。
    .filter((path) => !known.has(path)); // 排除已在数据库登记的路径；!取反。
}

/** 清扫当前用户遗留的未完成文档和孤儿文件。从不抛错。 */
export async function sweepUnfinished(db: Db, userId: string): Promise<{ documents: number; files: number }> { // 清扫异步函数；返回文档数与文件数。
  const result = { documents: 0, files: 0 }; // 初始化计数对象。

  try {
    const { data: rows, error } = await db // 从查询响应解构data并命名为rows，同时取error。
      .from("documents")
      .select("id, storage_path, processing_status, created_at")
      .eq("user_id", userId);

    if (error || !rows) { // 查询报错或无数据时进入失败分支。
      console.error("[cleanup] cannot list documents:", error?.message);
      return result; // 提前返回当前零计数。
    }

    const docs = rows as DocumentRow[]; // 类型断言：把数据库行视为DocumentRow数组。

    for (const doc of docs.filter((d) => isStaleUnfinished(d)).slice(0, MAX_SWEEP)) { // 先筛过期文档再限制最多MAX_SWEEP条。
      if (await discardDocument(db, userId, doc)) result.documents++; // 等删除成功才将文档计数加一。
    }

    const { data: listed, error: listError } = await db.storage.from(BUCKET).list(userId, { limit: 1000 }); // 列出用户目录最多1000个存储对象。

    if (listError || !listed) { // 存储列表失败或为空时记录错误。
      console.error("[cleanup] cannot list storage files:", listError?.message);
      return result; // 返回已完成的文档清理计数。
    }

    const orphans = findOrphanFiles(listed, docs, userId); // 找出超时且无数据库引用的孤儿文件。

    if (orphans.length > 0) { // 有孤儿文件才调用删除。
      const { error: removeError } = await db.storage.from(BUCKET).remove(orphans); // 批量删除孤儿路径。

      if (removeError) { // 删除失败只记录，不抛出。
        console.error("[cleanup] cannot remove orphan files:", removeError.message);
      } else {
        result.files = orphans.length; // 成功后记录删除数量。
      }
    }
  } catch (error) {
    console.error("[cleanup] sweep failed:", describe(error)); // 捕获整个清扫过程的意外错误。
  }

  return result; // 返回实际清掉的记录数和文件数。
} // 结束清扫函数。
