"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const supabase = createClient();

  async function handleUpload() {
    if (!file) {
      setMessage("Please select a PDF file.");
      return;
    }

    if (file.type !== "application/pdf") {
      setMessage("Only PDF files are allowed.");
      return;
    }

    setIsUploading(true);
    setMessage("");

    try {
      // Get the currently logged-in user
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
      const fileName = `${Date.now()}-${file.name}`;

      // Create the Storage path
      const filePath = `${user.id}/${fileName}`;

      // Upload the file to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from("study-documents")
        .upload(filePath, file);

      if (uploadError) {
        setMessage(uploadError.message);
        setIsUploading(false);
        return;
      }

      // Save file information into the documents table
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

  return (
    <main>
      <h1>Upload Document</h1>

      <p>Upload your study document.</p>

      <input
        type="file"
        accept="application/pdf"
        onChange={(event) => {
          const selectedFile = event.target.files?.[0] ?? null;

          setFile(selectedFile);
          setMessage("");
        }}
      />

      <button
        type="button"
        onClick={handleUpload}
        disabled={isUploading}
      >
        {isUploading ? "Uploading..." : "Upload"}
      </button>

      {file && (
        <p>
          Selected file: {file.name}
        </p>
      )}

      {message && (
        <p>
          {message}
        </p>
      )}
    </main>
  );
}