// 文件选择、上传进度及 Supabase 浏览器 SDK 都在客户端操作。
"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/app/components/Spinner";

// 上传页面：选择 PDF，将文件写入 Storage，再创建 documents 元数据行。
export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const supabase = createClient();

  // 执行上传步骤；先检查文件，再验证用户，最后依次写 Storage 和数据库。
  async function handleUpload() {
    // 没选文件时不继续执行上传。
    if (!file) {
      setMessage("Please select a PDF file.");
      return;
    }

    // 前端 MIME 检查只改善用户体验，后端/Storage 仍应配置自己的安全校验。
    if (file.type !== "application/pdf") {
      setMessage("Only PDF files are allowed.");
      return;
    }

    setIsUploading(true);
    setMessage("");

    try {
      // Get the currently logged-in user
      // 取得 Supabase 当前用户，文件路径会放在该用户 ID 目录下。
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setMessage("You must be logged in.");
        setIsUploading(false);
        return;
      }

      // Create a unique file name
      // 时间戳加原文件名，降低同名文件互相覆盖的概率。
      const fileName = `${Date.now()}-${file.name}`;

      // Create the Storage path
      // Storage 对象路径以用户 ID 分目录，方便访问策略按用户隔离。
      const filePath = `${user.id}/${fileName}`;

      // Upload the file to Supabase Storage
      // 先上传实际文件到 study-documents bucket。
      const { error: uploadError } = await supabase.storage
        .from("study-documents")
        .upload(filePath, file);

      if (uploadError) {
        setMessage(uploadError.message);
        setIsUploading(false);
        return;
      }

      // Save file information into the documents table
      // 文件上传成功后，再保存文件名、标题和 Storage path 等数据库元数据。
      const { error: databaseError } = await supabase
        .from("documents")
        .insert({
          user_id: user.id,
          title: file.name.replace(/\.pdf$/i, ""),
          file_name: file.name,
          file_type: "pdf",
          storage_path: filePath,
          processing_status: "uploaded",
        });

      // Check database error
      if (databaseError) {
        console.error(databaseError);

        setMessage(
          "File uploaded, but failed to save document information."
        );

        setIsUploading(false);
        return;
      }

      // Upload and database insert both succeeded
      setMessage("File uploaded and saved successfully!");

    } catch (error) {
      console.error(error);
      setMessage("Something went wrong.");
    }

    setIsUploading(false);
  }

  // 该页面的成功消息都包含 successfully，用它切换提示颜色和辅助角色。
  const isSuccess = /successfully/i.test(message);

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
        Upload Document
      </h1>
      <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
        Upload your study document.
      </p>

      <div className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900/50">
        {/* 透明的原生文件输入铺满虚线框，因此点击/拖入都由浏览器文件控件处理。 */}
        <div
          className={`relative flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center transition ${
            file
              ? "border-indigo-500 bg-indigo-50/50 dark:border-indigo-400 dark:bg-indigo-500/5"
              : "border-neutral-300 hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-neutral-700 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-500/5"
          }`}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="M17 8l-5-5-5 5" />
              <path d="M12 3v12" />
            </svg>
          </div>

          {file ? (
            <>
              <p className="mt-4 max-w-full truncate text-sm font-medium text-neutral-900 dark:text-neutral-50">
                {file.name}
              </p>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {(file.size / 1024 / 1024).toFixed(2)} MB · Click to choose a different file
              </p>
            </>
          ) : (
            <>
              <p className="mt-4 text-sm font-medium text-neutral-900 dark:text-neutral-50">
                Click to choose a PDF, or drag it here
              </p>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                PDF files only
              </p>
            </>
          )}

          <input
            type="file"
            accept="application/pdf"
            aria-label="Choose a PDF file"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onChange={(event) => {
              const selectedFile = event.target.files?.[0] ?? null;

              setFile(selectedFile);
              setMessage("");
            }}
          />
        </div>

        {message && (
          <p
            role={isSuccess ? "status" : "alert"}
            className={`mt-4 rounded-lg border px-3 py-2 text-sm ${
              isSuccess
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            }`}
          >
            {message}{" "}
            {isSuccess && (
              <Link
                href="/dashboard/documents"
                className="font-medium underline underline-offset-4"
              >
                View documents →
              </Link>
            )}
          </p>
        )}

        <button
          type="button"
          onClick={handleUpload}
          disabled={isUploading}
          className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400"
        >
          {isUploading && <Spinner />}
          {isUploading ? "Uploading..." : "Upload"}
        </button>
      </div>
    </div>
  );
}
