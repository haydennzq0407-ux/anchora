import "pdf-parse/worker";
import { NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";

import { createClient } from "@/lib/supabase/server";
import { generateEmbedding } from "@/lib/openrouter";

function splitTextIntoChunks(
  text: string,
  chunkSize: number = 1000,
  overlap: number = 200
) {
  const chunks: string[] = [];

  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);

    const chunk = text.slice(start, end).trim();

    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    if (end === text.length) {
      break;
    }

    start = end - overlap;
  }

  return chunks;
}

export async function POST(request: Request) {
  try {
    // 1. Create Supabase server client
    const supabase = await createClient();

    // 2. Check the currently logged-in user
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        {
          error: "You must be logged in.",
        },
        {
          status: 401,
        }
      );
    }

    // 3. Get document ID from the request
    const body = await request.json();

    const documentId = body.documentId;

    if (!documentId) {
      return NextResponse.json(
        {
          error: "documentId is required.",
        },
        {
          status: 400,
        }
      );
    }

    // 4. Find the document belonging to the current user
    const { data: document, error: documentError } =
      await supabase
        .from("documents")
        .select(
          "id, user_id, file_name, storage_path, file_type, processing_status"
        )
        .eq("id", documentId)
        .eq("user_id", user.id)
        .single();

    if (documentError || !document) {
      return NextResponse.json(
        {
          error: "Document not found.",
        },
        {
          status: 404,
        }
      );
    }

    const { error: statusError } = await supabase
      .from("documents")
      .update({
        processing_status: "processing",
      })
      .eq("id", document.id)
      .eq("user_id", user.id);

    if (statusError) {
      console.error(statusError);

      return NextResponse.json(
        { error: "Failed to update document status." },
        { status: 500 }
      );
    }

    // 5. Download the PDF from Supabase Storage
    const { data: fileData, error: downloadError } =
      await supabase.storage
        .from("study-documents")
        .download(document.storage_path);

    if (downloadError || !fileData) {
      console.error(downloadError);

      await supabase
        .from("documents")
        .update({
          processing_status: "uploaded",
        })
        .eq("id", document.id)
        .eq("user_id", user.id);

      return NextResponse.json(
        { error: "Failed to download the PDF." },
        { status: 500 }
      );
    }

    // 6. Convert the downloaded file into an ArrayBuffer
    const arrayBuffer = await fileData.arrayBuffer();

    // 7. Convert ArrayBuffer into Node.js Buffer
    const buffer = Buffer.from(arrayBuffer);

    // 8. Create the PDF parser
    const parser = new PDFParse({
      data: buffer,
    });

    // 9. Extract text from the PDF
    const pdfData = await parser.getText();

    // 10. Get the extracted text
    const extractedText = pdfData.text;

    // 11. Release parser resources
    await parser.destroy();

    const cleanedText = extractedText
      .replace(/\s+/g, " ")
      .trim();

    const chunks = splitTextIntoChunks(
      cleanedText,
      1000,
      200
    );

    if (chunks.length === 0) {
      await supabase
        .from("documents")
        .update({
          processing_status: "uploaded",
        })
        .eq("id", document.id)
        .eq("user_id", user.id);

      return NextResponse.json(
        { error: "No readable text was found in this PDF." },
        { status: 400 }
      );
    }

    const chunkRows = [];

      for (let index = 0; index < chunks.length; index++) {
        const chunk = chunks[index];

        const embedding = await generateEmbedding(chunk);

        chunkRows.push({
          document_id: document.id,
          chunk_index: index,
          content: chunk,
          embedding,
        });
      }

    const { error: deleteChunksError } = await supabase
      .from("document_chunks")
      .delete()
      .eq("document_id", document.id);

    if (deleteChunksError) {
      console.error(deleteChunksError);

      return NextResponse.json(
        { error: "Failed to remove old document chunks." },
        { status: 500 }
      );
    }

    const { error: chunkError } = await supabase
      .from("document_chunks")
      .insert(chunkRows);

    if (chunkError) {
      console.error(chunkError);

      await supabase
        .from("documents")
        .update({
          processing_status: "uploaded",
        })
        .eq("id", document.id)
        .eq("user_id", user.id);

      return NextResponse.json(
        { error: "Failed to save document chunks." },
        { status: 500 }
      );
    }

    const { error: processedStatusError } = await supabase
      .from("documents")
      .update({
        processing_status: "processed",
      })
      .eq("id", document.id)
      .eq("user_id", user.id);

    if (processedStatusError) {
      console.error(processedStatusError);

      return NextResponse.json(
        { error: "Chunks were saved, but failed to update document status." },
        { status: 500 }
      );
    }

    // 12. Return the extracted text
    return NextResponse.json({
      success: true,
      documentId: document.id,
      fileName: document.file_name,
      textLength: extractedText.length,
      chunkCount: chunks.length,
    });

  } catch (error) {
    console.error(error);

    return NextResponse.json(
      {
        error: "Failed to process PDF.",
      },
      {
        status: 500,
      }
    );
  }
}