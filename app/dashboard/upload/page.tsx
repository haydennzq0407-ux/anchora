"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/app/components/Spinner";

type Stage = "idle" | "uploading" | "processing";

type FileKind = "pdf" | "docx";

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Decide the file type from the extension, and reject files whose MIME type clearly disagrees.
// Some browsers report an empty MIME type for Word files, so an empty type is accepted.
function getFileKind(file: File): FileKind | null {
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf") && (file.type === "application/pdf" || file.type === "")) {
    return "pdf";
  }

  if (name.endsWith(".docx") && (file.type === DOCX_MIME || file.type === "")) {
    return "docx";
  }

  return null;
}

type Notice = {
  kind: "success" | "error";
  text: string;
  linkLabel?: string;
} | null;

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [stage, setStage] = useState<Stage>("idle");
  // Changing the key remounts the file input so the same file can be chosen again
  const [inputKey, setInputKey] = useState(0);

  // Identifies the current upload. When the page is hidden we bump it so that a request
  // that is still running cannot change this page's state afterwards.
  const runRef = useRef(0);

  const supabase = createClient();

  // With cacheComponents, Next.js keeps this page mounted but hidden (React Activity) while
  // the user is on another route, so its state survives. Reset it when the page is hidden,
  // otherwise coming back would show an old message and the previously chosen file.
  useLayoutEffect(() => {
    return () => {
      runRef.current += 1;
      setStage("idle");
      setNotice(null);
      setFile(null);
      setInputKey((key) => key + 1);
    };
  }, []);

  async function handleUpload() {
    if (stage !== "idle") {
      return;
    }

    if (!file) {
      setNotice({ kind: "error", text: "Please select a PDF or Word (.docx) file." });
      return;
    }

    const fileKind = getFileKind(file);

    if (!fileKind) {
      setNotice({
        kind: "error",
        text: file.name.toLowerCase().endsWith(".doc")
          ? "Older Word files (.doc) are not supported. Please save the file as .docx and upload it again."
          : "Only PDF and Word (.docx) files are allowed.",
      });
      return;
    }

    const run = ++runRef.current;
    const isStale = () => run !== runRef.current;

    setNotice(null);
    setStage("uploading");

    let documentCreated = false;

    try {
      // Get the currently logged-in user
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (isStale()) return;

      if (userError || !user) {
        setNotice({ kind: "error", text: "You must be logged in." });
        return;
      }

      // Use a random name for the stored file: names with non-English characters or special
      // symbols can be rejected by Storage. The original name is kept in the database.
      const filePath = `${user.id}/${crypto.randomUUID()}.${fileKind}`;

      // 1. Upload the file to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from("study-documents")
        .upload(filePath, file);

      if (isStale()) return;

      if (uploadError) {
        setNotice({ kind: "error", text: uploadError.message });
        return;
      }

      // 2. Save the file information and get the new document id
      const { data: document, error: databaseError } = await supabase
        .from("documents")
        .insert({
          user_id: user.id,
          title: file.name.replace(/\.(pdf|docx)$/i, ""),
          file_name: file.name,
          file_type: fileKind,
          storage_path: filePath,
          processing_status: "uploaded",
        })
        .select("id")
        .single();

      if (databaseError || !document) {
        console.error(databaseError);

        // Do not leave an orphan file in Storage
        await supabase.storage.from("study-documents").remove([filePath]);

        if (isStale()) return;

        setNotice({
          kind: "error",
          text: "The file was uploaded, but saving the document information failed. Please try again.",
        });
        return;
      }

      documentCreated = true;

      if (isStale()) return;

      // 3. Process the document right away (parse, chunk, topics, embeddings)
      setStage("processing");

      const response = await fetch("/api/documents/process", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ documentId: document.id }),
      });

      const result = await response.json().catch(() => null);

      if (isStale()) return;

      if (!response.ok) {
        setNotice({
          kind: "error",
          text: `Your file was uploaded, but processing failed: ${
            result?.error || "unknown error"
          } You can retry from the documents page.`,
          linkLabel: "Open documents →",
        });
        return;
      }

      setNotice({
        kind: "success",
        text: `Uploaded and processed successfully. Created ${result.chunkCount} chunks across ${result.topicCount} topics.`,
        linkLabel: "Generate a quiz →",
      });

      // Ready for the next upload
      setFile(null);
      setInputKey((key) => key + 1);
    } catch (error) {
      console.error(error);

      if (isStale()) return;

      setNotice({
        kind: "error",
        text: documentCreated
          ? "Your file was uploaded, but processing could not be completed. You can retry from the documents page."
          : "Something went wrong.",
        linkLabel: documentCreated ? "Open documents →" : undefined,
      });
    } finally {
      if (!isStale()) {
        setStage("idle");
      }
    }
  }

  const isBusy = stage !== "idle";

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
        Upload Document
      </h1>
      <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
        Upload your study document. It is processed automatically after upload, so you can
        generate quizzes right away.
      </p>

      <div className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900/50">
        {/* The native file input covers the whole zone, so click and drag & drop both work. */}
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
                Click to choose a PDF or Word file, or drag it here
              </p>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                PDF or Word (.docx) files
              </p>
            </>
          )}

          <input
            key={inputKey}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            aria-label="Choose a PDF or Word file"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onChange={(event) => {
              const selectedFile = event.target.files?.[0] ?? null;

              setFile(selectedFile);
              setNotice(null);
            }}
          />
        </div>

        {stage === "processing" && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300"
          >
            <Spinner className="h-4 w-4" />
            Processing your document: reading the text, creating topics and embeddings. This can take a
            minute or more, please keep this page open.
          </p>
        )}

        {notice && (
          <p
            role={notice.kind === "success" ? "status" : "alert"}
            className={`mt-4 rounded-lg border px-3 py-2 text-sm ${
              notice.kind === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            }`}
          >
            {notice.text}{" "}
            {notice.linkLabel && (
              <Link
                href="/dashboard/documents"
                className="font-medium underline underline-offset-4"
              >
                {notice.linkLabel}
              </Link>
            )}
          </p>
        )}

        <button
          type="button"
          onClick={handleUpload}
          disabled={isBusy}
          className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400"
        >
          {isBusy && <Spinner />}
          {stage === "uploading" ? "Uploading..." : stage === "processing" ? "Processing..." : "Upload"}
        </button>
      </div>
    </div>
  );
}
