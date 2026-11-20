import type { SupabaseClient } from "@supabase/supabase-js";

export type DocumentOption = { id: string; title: string };

/** 带有可直接展示给用户的 message */
export class DocumentsLoadError extends Error {}

/** 读取当前用户已处理完成的文档（最新的在前），供各页面的文档选择器使用 */
export async function fetchProcessedDocuments(supabase: SupabaseClient): Promise<DocumentOption[]> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) throw new DocumentsLoadError("You must be logged in.");

  const { data, error } = await supabase
    .from("documents")
    .select("id, title")
    .eq("user_id", user.id)
    .eq("processing_status", "processed")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    throw new DocumentsLoadError("Failed to load your documents.");
  }

  return data ?? [];
}
