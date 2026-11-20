"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { cleanupUnfinishedUploads } from "@/lib/upload";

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

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const supabase = createClient();

  // With cacheComponents, Next.js keeps this page mounted but hidden (React Activity) while
  // the user is on another route, so its state survives. Clear old banners when the page is hidden.
  useLayoutEffect(() => {
    return () => {
      setMessage("");
    };
  }, []);

  // Load the user's documents once when the page first opens
  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      try {
        // Get the currently logged-in user
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          if (!cancelled) setMessage("You must be logged in.");
          if (!cancelled) setLoading(false);
          return;
        }

        // First remove leftovers of uploads that never finished, so they are not listed
        await cleanupUnfinishedUploads();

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
          if (!cancelled) setMessage(error.message);
          if (!cancelled) setLoading(false);
          return;
        }

        if (!cancelled) setDocuments(data ?? []);
      } catch (error) {
        console.error(error);
        if (!cancelled) setMessage("Something went wrong.");
      }

      if (!cancelled) setLoading(false);
    }

    void loadDocuments();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const statusStyles: Record<string, { label: string; badge: string; dot: string }> = {
    uploaded: {
      label: "Uploaded",
      badge: "bg-neutral-100 text-neutral-600  ",
      dot: "bg-neutral-400",
    },
    processing: {
      label: "Processing",
      badge: "bg-amber-50 text-amber-700  ",
      dot: "bg-amber-500 animate-pulse",
    },
    processed: {
      label: "Processed",
      badge: "bg-emerald-50 text-emerald-700  ",
      dot: "bg-emerald-500",
    },
    failed: {
      label: "Failed",
      badge: "bg-red-50 text-red-700  ",
      dot: "bg-red-500",
    },
  };

  // Every success message in this page contains "successfully"; anything else is an error.
  const isSuccess = /successfully/i.test(message);

  const actionButton =
    "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div>
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            My Documents
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500">
            View your uploaded study documents.
          </p>
        </div>

        <Link
          href="/dashboard/chat"
          className="inline-flex h-9 shrink-0 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500"
        >
          Upload in Chat
        </Link>
      </div>

      {!loading && message && (
        <p
          role={isSuccess ? "status" : "alert"}
          className={`mt-6 rounded-lg border px-3 py-2 text-sm ${
            isSuccess
              ? "border-emerald-200 bg-emerald-50 text-emerald-700   "
              : "border-red-200 bg-red-50 text-red-700   "
          }`}
        >
          {message}
        </p>
      )}

      {loading && (
        <div className="mt-8 space-y-3" aria-busy="true" aria-label="Loading documents">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[88px] animate-pulse rounded-2xl border border-neutral-200 bg-white"
            />
          ))}
        </div>
      )}

      {!loading && !message && documents.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
            </svg>
          </div>
          <p className="mt-4 text-sm font-medium text-neutral-900">
            No documents yet
          </p>
          <p className="mt-1 text-sm text-neutral-500">
            You have not uploaded any documents yet.
          </p>
          <Link
            href="/dashboard/chat"
            className="mt-5 inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500"
          >
            Upload your first document in Chat
          </Link>
        </div>
      )}

      {!loading && documents.length > 0 && (
        <ul className="mt-8 space-y-3">
          {documents.map((document) => {
            const status =
              statusStyles[document.processing_status] ?? {
                label: document.processing_status,
                badge: "bg-neutral-100 text-neutral-600  ",
                dot: "bg-neutral-400",
              };
            return (
              <li
                key={document.id}
                className="flex flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-4 transition hover:border-neutral-300 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-[10px] font-bold uppercase tracking-wide text-neutral-600">
                    {document.file_type}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-neutral-900">
                        {document.title}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${status.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-neutral-500">
                      {document.file_name} ·{" "}
                      {new Date(document.created_at).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                    {document.processing_status === "failed" && document.error_message && (
                      <p className="mt-1 text-xs text-red-600">
                        {document.error_message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleView(document)}
                    className={`${actionButton} border border-neutral-200 text-neutral-700 hover:bg-neutral-50   `}
                  >
                    {document.file_type === "docx" ? "Download" : "View PDF"}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(document)}
                    className={`${actionButton} text-red-600 hover:bg-red-50  `}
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
