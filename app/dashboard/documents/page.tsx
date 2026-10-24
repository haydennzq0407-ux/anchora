"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/app/components/Spinner";

type Document = {
  id: string;
  title: string;
  file_name: string;
  file_type: string;
  storage_path: string;
  processing_status: string;
  error_message: string | null;
  created_at: string;
};

// Question counts the user can choose from (the API accepts 1-10)
const QUIZ_COUNT_OPTIONS = [3, 5, 10] as const;
const DEFAULT_QUIZ_COUNT = 5;

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  // Chosen number of questions per document (falls back to the default)
  const [questionCounts, setQuestionCounts] = useState<Record<string, number>>({});

  const router = useRouter();

  const supabase = createClient();

  // With cacheComponents, Next.js keeps this page mounted but hidden (React Activity) while
  // the user is on another route, so its state survives. Reset the temporary "busy" and
  // banner state when the page is hidden, otherwise coming back from the quiz page would
  // still show "Generating...". useLayoutEffect makes the reset run before the page is hidden.
  useLayoutEffect(() => {
    return () => {
      setGeneratingId(null);
      setMessage("");
    };
  }, []);

  useEffect(() => {
    loadDocuments();
  }, []);

  async function loadDocuments() {
    setLoading(true);

    try {
      // Get the currently logged-in user
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setMessage("You must be logged in.");
        setLoading(false);
        return;
      }

      // Get documents belonging to the current user
      const { data, error } = await supabase
        .from("documents")
        .select(
          "id, title, file_name, file_type, storage_path, processing_status, error_message, created_at"
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) {
        console.error(error);
        setMessage(error.message);
        setLoading(false);
        return;
      }

      setDocuments(data ?? []);
    } catch (error) {
      console.error(error);
      setMessage("Something went wrong.");
    }

    setLoading(false);
  }

  async function handleDelete(document: Document) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${document.file_name}"?`
    );

    if (!confirmed) {
      return;
    }

    try {
      // Delete the file from Supabase Storage
      const { error: storageError } = await supabase.storage
        .from("study-documents")
        .remove([document.storage_path]);

      if (storageError) {
        console.error(storageError);
        setMessage(storageError.message);
        return;
      }

      // Delete the document record from the database
      const { error: databaseError } = await supabase
        .from("documents")
        .delete()
        .eq("id", document.id);

      if (databaseError) {
        console.error(databaseError);
        setMessage(databaseError.message);
        return;
      }

      // Remove the deleted document from the page
      setDocuments((currentDocuments) =>
        currentDocuments.filter(
          (item) => item.id !== document.id
        )
      );

      setMessage("Document deleted successfully!");

    } catch (error) {
      console.error(error);
      setMessage("Something went wrong.");
    }
  }

    async function handleView(document: Document) {
      try {
          const { data, error } = await supabase.storage
          .from("study-documents")
          .createSignedUrl(document.storage_path, 60);

          if (error) {
          console.error(error);
          setMessage(error.message);
          return;
          }

          window.open(data.signedUrl, "_blank");
      } catch (error) {
          console.error(error);
          setMessage("Unable to open the document.");
      }
    }

    async function handleProcess(document: Document) {
      if (processingId) {
        return;
      }

      try {
        setProcessingId(document.id);
        setMessage("");

        const response = await fetch("/api/documents/process", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            documentId: document.id,
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          setMessage(result.error || "Failed to process PDF.");
          return;
        }

        console.log("Processed PDF:", result);

        setMessage(
          `PDF processed successfully. Created ${result.chunkCount} chunks across ${result.topicCount} topics.`
        );

        await loadDocuments();
      } catch (error) {
        console.error(error);
        setMessage("Failed to process PDF.");
      } finally {
        setProcessingId(null);
      }
    }
  async function handleGenerateQuiz(document: Document) {
    if (processingId || generatingId) {
      return;
    }

    let navigating = false;

    try {
      setGeneratingId(document.id);
      setMessage("");

      const response = await fetch("/api/quiz/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          documentId: document.id,
          count: questionCounts[document.id] ?? DEFAULT_QUIZ_COUNT,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.quiz?.id) {
        setMessage(result?.error || "Failed to generate the quiz.");
        return;
      }

      // Keep the button in its "Generating..." state while the next page loads
      navigating = true;
      router.push(`/dashboard/quiz/${result.quiz.id}`);
    } catch (error) {
      console.error(error);
      setMessage("Failed to generate the quiz.");
    } finally {
      if (!navigating) {
        setGeneratingId(null);
      }
    }
  }

  const statusStyles: Record<string, { label: string; badge: string; dot: string }> = {
    uploaded: {
      label: "Uploaded",
      badge: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300",
      dot: "bg-neutral-400",
    },
    processing: {
      label: "Processing",
      badge: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
      dot: "bg-amber-500 animate-pulse",
    },
    processed: {
      label: "Processed",
      badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
      dot: "bg-emerald-500",
    },
    failed: {
      label: "Failed",
      badge: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
      dot: "bg-red-500",
    },
  };

  // Every success message in this page contains "successfully"; anything else is an error.
  const isSuccess = /successfully/i.test(message);

  // Only one long-running action at a time
  const busy = processingId !== null || generatingId !== null;

  const actionButton =
    "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
            My Documents
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
            View your uploaded study documents.
          </p>
        </div>

        <Link
          href="/dashboard/upload"
          className="inline-flex h-9 shrink-0 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400"
        >
          Upload
        </Link>
      </div>

      {!loading && message && (
        <p
          role={isSuccess ? "status" : "alert"}
          className={`mt-6 rounded-lg border px-3 py-2 text-sm ${
            isSuccess
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          {message}
        </p>
      )}

      {generatingId && (
        <p
          role="status"
          className="mt-6 flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300"
        >
          <Spinner className="h-4 w-4" />
          Generating your {questionCounts[generatingId] ?? DEFAULT_QUIZ_COUNT}-question quiz. This can take a minute or more, please keep this page open.
        </p>
      )}

      {loading && (
        <div className="mt-8 space-y-3" aria-busy="true" aria-label="Loading documents">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[88px] animate-pulse rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900/50"
            />
          ))}
        </div>
      )}

      {!loading && !message && documents.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center dark:border-neutral-700">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
            </svg>
          </div>
          <p className="mt-4 text-sm font-medium text-neutral-900 dark:text-neutral-50">
            No documents yet
          </p>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            You have not uploaded any documents yet.
          </p>
          <Link
            href="/dashboard/upload"
            className="mt-5 inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400"
          >
            Upload your first PDF
          </Link>
        </div>
      )}

      {!loading && documents.length > 0 && (
        <ul className="mt-8 space-y-3">
          {documents.map((document) => {
            const status =
              statusStyles[document.processing_status] ?? {
                label: document.processing_status,
                badge: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300",
                dot: "bg-neutral-400",
              };
            const isProcessingThis = processingId === document.id;
            const isGeneratingThis = generatingId === document.id;
            const isProcessed = document.processing_status === "processed";

            return (
              <li
                key={document.id}
                className="flex flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-4 transition hover:border-neutral-300 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-[10px] font-bold uppercase tracking-wide text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                    {document.file_type}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-50">
                        {document.title}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${status.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-neutral-500 dark:text-neutral-400">
                      {document.file_name} ·{" "}
                      {new Date(document.created_at).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                    {document.processing_status === "failed" && document.error_message && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {document.error_message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleView(document)}
                    disabled={busy}
                    className={`${actionButton} border border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800`}
                  >
                    View PDF
                  </button>

                  {isProcessed && (
                    <>
                      <select
                        aria-label={`Number of questions for ${document.title}`}
                        value={questionCounts[document.id] ?? DEFAULT_QUIZ_COUNT}
                        onChange={(event) =>
                          setQuestionCounts((current) => ({
                            ...current,
                            [document.id]: Number(event.target.value),
                          }))
                        }
                        disabled={busy}
                        className="h-8 rounded-lg border border-neutral-200 bg-white px-2 text-xs font-medium text-neutral-700 transition disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300"
                      >
                        {QUIZ_COUNT_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option} questions
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleGenerateQuiz(document)}
                        disabled={busy}
                        className={`${actionButton} bg-indigo-600 text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400`}
                      >
                        {isGeneratingThis && <Spinner className="h-3.5 w-3.5" />}
                        {isGeneratingThis ? "Generating..." : "Generate quiz"}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => handleProcess(document)}
                    disabled={busy}
                    className={`${actionButton} ${
                      isProcessed
                        ? "border border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                        : "bg-indigo-600 text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400"
                    }`}
                  >
                    {isProcessingThis && <Spinner className="h-3.5 w-3.5" />}
                    {isProcessingThis
                      ? "Processing..."
                      : document.processing_status === "failed"
                        ? "Retry"
                        : isProcessed
                          ? "Reprocess"
                          : "Process PDF"}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(document)}
                    disabled={busy}
                    className={`${actionButton} text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40`}
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
