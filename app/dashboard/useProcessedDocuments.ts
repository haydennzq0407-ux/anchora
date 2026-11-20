"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DocumentsLoadError, fetchProcessedDocuments, type DocumentOption } from "@/lib/documents-client";

/**
 * 加载当前用户已处理的文档，并管理“当前选中的文档”。
 * documents 为 null 表示还在加载；重新加载后若原选中的文档仍存在则保持，否则选最新的一份。
 */
export function useProcessedDocuments() {
  const [documents, setDocuments] = useState<DocumentOption[] | null>(null);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetchProcessedDocuments(createClient())
      .then((list) => {
        if (cancelled) return;
        setError("");
        setDocuments(list);
        setSelectedId((current) => (current && list.some((d) => d.id === current) ? current : (list[0]?.id ?? null)));
      })
      .catch((loadError) => {
        if (cancelled) return;
        console.error(loadError);
        setError(loadError instanceof DocumentsLoadError ? loadError.message : "Failed to load your documents.");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  /** 新上传的文档放到最前并设为当前文档 */
  const addDocument = useCallback((document: DocumentOption) => {
    setDocuments((prev) => [document, ...(prev ?? []).filter((d) => d.id !== document.id)]);
    setSelectedId(document.id);
  }, []);

  return { documents, error, selectedId, setSelectedId, addDocument };
}
