"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Document = {
  id: string;
  title: string;
  file_name: string;
  file_type: string;
  storage_path: string;
  processing_status: string;
  created_at: string;
};

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const supabase = createClient();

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
          "id, title, file_name, file_type, storage_path, processing_status, created_at"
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
          `PDF processed successfully. Extracted ${result.textLength} characters and created ${result.chunkCount} chunks.`
        );

        await loadDocuments();
      } catch (error) {
        console.error(error);
        setMessage("Failed to process PDF.");
      } finally {
        setProcessingId(null);
      }
    }
  return (
    <main>
      <h1>My Documents</h1>

      <p>
        View your uploaded study documents.
      </p>

      {loading && <p>Loading documents...</p>}

      {!loading && message && (
        <p>{message}</p>
      )}

      {!loading && !message && documents.length === 0 && (
        <p>
          You have not uploaded any documents yet.
        </p>
      )}

      {!loading && documents.length > 0 && (
        <section>
          {documents.map((document) => (
            <article key={document.id}>
              <h2>{document.title}</h2>

              <p>
                File name: {document.file_name}
              </p>

              <p>
                Type: {document.file_type}
              </p>

              <p>
                Status:{" "}
                {document.processing_status === "uploaded"
                  ? "Uploaded"
                  : document.processing_status === "processing"
                  ? "Processing"
                  : document.processing_status === "processed"
                  ? "Processed"
                  : document.processing_status}
              </p>

              <p>
                Uploaded:{" "}
                {new Date(
                  document.created_at
                ).toLocaleString()}
              </p>

            <button
              type="button"
              onClick={() => handleView(document)}
              disabled={processingId !== null}
            >
              View PDF
            </button>
            <button
              type="button"
              onClick={() => handleProcess(document)}
              disabled={processingId !== null}
            >
              {processingId === document.id
                ? "Processing..."
                : "Process PDF"}
            </button>

            <button
              type="button"
              onClick={() => handleDelete(document)}
              disabled={processingId !== null}
            >
              Delete
            </button>

              <hr />
            </article>
          ))}
        </section>
      )}
    </main>
  );
}