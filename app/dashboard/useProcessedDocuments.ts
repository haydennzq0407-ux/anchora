"use client";

import { useCallback, useEffect, useState } from "react"; // 导入React状态、副作用和记忆回调Hook。
import { createClient } from "@/lib/supabase/client"; // 导入浏览器数据库客户端工厂。
import { DocumentsLoadError, fetchProcessedDocuments, type DocumentOption } from "@/lib/documents-client"; // 导入错误类、查询函数和文档类型。

/**
 * 加载当前用户已处理的文档，并管理“当前选中的文档”。
 * documents 为 null 表示还在加载；重新加载后若原选中的文档仍存在则保持，否则选最新的一份。
 */
export function useProcessedDocuments() { // 自定义Hook：加载文档并维护选中项。
  const [documents, setDocuments] = useState<DocumentOption[] | null>(null); // useState返回当前值和更新函数；null表示仍在加载。
  const [error, setError] = useState(""); // 错误消息状态，初始空字符串。
  const [selectedId, setSelectedId] = useState<string | null>(null); // 当前文档ID状态，可空。

  useEffect(() => { // 组件挂载后执行一次异步读取副作用。
    let cancelled = false; // 标记组件是否已卸载，防止过期更新。

    fetchProcessedDocuments(createClient()) // 创建客户端并读取已处理文档。
      .then((list) => { // Promise成功时接收列表。
        if (cancelled) return; // 已卸载就不更新状态。
        setError(""); // 清除旧错误。
        setDocuments(list); // 保存文档列表。
        setSelectedId((current) => (current && list.some((d) => d.id === current) ? current : (list[0]?.id ?? null)));
      })
      .catch((loadError) => { // 捕获请求失败。
        if (cancelled) return; // 已卸载则不处理错误。
        console.error(loadError); // 详细错误写入开发者控制台。
        setError(loadError instanceof DocumentsLoadError ? loadError.message : "Failed to load your documents.");
      });

    return () => { // useEffect清理函数在卸载时执行。
      cancelled = true; // 阻止未完成请求更新状态。
    };
  }, []);

  /** 新上传的文档放到最前并设为当前文档 */
  const addDocument = useCallback((document: DocumentOption) => { // 创建稳定回调，把新文档加入列表。
    setDocuments((prev) => [document, ...(prev ?? []).filter((d) => d.id !== document.id)]); // 函数式更新；过滤旧重复项后将新文档放首位。
    setSelectedId(document.id);
  }, []);

  return { documents, error, selectedId, setSelectedId, addDocument }; // 返回状态和可调用的更新函数。
}
