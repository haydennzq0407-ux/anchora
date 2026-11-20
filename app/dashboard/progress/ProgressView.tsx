"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Spinner from "@/app/components/Spinner";
import DocumentPicker from "../DocumentPicker";
import { useProcessedDocuments } from "../useProcessedDocuments";
import MasteryReport from "./MasteryReport";
import type { MasteryData } from "./types";

// How many questions a "Practice this topic" quiz has
const PRACTICE_QUESTION_COUNT = 5;

export default function ProgressView() {
  const { documents, error: documentsError, selectedId, setSelectedId } = useProcessedDocuments();

  const [data, setData] = useState<MasteryData | null>(null);
  const [dataError, setDataError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [practisingKey, setPractisingKey] = useState<string | null>(null);
  const [practiceError, setPracticeError] = useState("");

  const router = useRouter();

  // Identifies the current practice request. It is bumped when the page is hidden, so a
  // request that finishes later does not navigate away from whatever page the user is on.
  const runRef = useRef(0);

  // With cacheComponents, Next.js keeps this page mounted but hidden (React Activity) while the
  // user is on another route. Reset the temporary state when the page is hidden; the data
  // itself is refreshed by the effects below when the page is shown again.
  useLayoutEffect(() => {
    return () => {
      runRef.current += 1;
      setPractisingKey(null);
      setPracticeError("");
    };
  }, []);

  // Load the mastery data of the selected document. The old data stays on screen while it
  // refreshes, so coming back from a quiz does not flash a loading skeleton.
  useEffect(() => {
    if (!selectedId) return;

    let cancelled = false;

    async function loadMastery() {
      try {
        setDataError("");

        const response = await fetch(`/api/mastery?documentId=${selectedId}`);
        const result = await response.json().catch(() => null);

        if (cancelled) return;

        if (!response.ok || !result?.success) {
          setDataError(result?.error || "Failed to load your progress.");
          return;
        }

        setData(result);
      } catch (error) {
        console.error(error);
        if (!cancelled) setDataError("Failed to load your progress.");
      }
    }

    loadMastery();

    return () => {
      cancelled = true;
    };
  }, [selectedId, reloadKey]);

  async function handlePractice(topicId: string) {
    if (!selectedId || practisingKey) return;

    const run = ++runRef.current;
    let navigating = false;

    try {
      setPractisingKey(topicId);
      setPracticeError("");

      const response = await fetch("/api/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: selectedId,
          topicId,
          count: PRACTICE_QUESTION_COUNT,
        }),
      });

      const result = await response.json().catch(() => null);

      // The user left this page while the quiz was being generated
      if (run !== runRef.current) return;

      if (!response.ok || !result?.quiz?.id) {
        setPracticeError(result?.error || "Failed to generate the quiz.");
        return;
      }

      // Stay in the "generating" state while the next page loads
      navigating = true;
      router.push(`/dashboard/quiz/${result.quiz.id}`);
    } catch (error) {
      console.error(error);
      if (run === runRef.current) setPracticeError("Failed to generate the quiz.");
    } finally {
      if (!navigating && run === runRef.current) {
        setPractisingKey(null);
      }
    }
  }

  // ---------- render ----------

  const ready = data !== null && data.documentId === selectedId;
  const selectedTitle = documents?.find((d) => d.id === selectedId)?.title;
  const practisingName =
    data?.topics.find((t) => t.topicId === practisingKey)?.topic ??
    data?.notPractised.find((t) => t.topicId === practisingKey)?.topic;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Progress
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500">
            See which topics you have mastered and which need more practice.
          </p>
        </div>

        {documents && documents.length > 1 && (
          <DocumentPicker
            ariaLabel="Choose a document for progress"
            options={documents}
            value={selectedId ?? ""}
            onChange={setSelectedId}
          />
        )}
      </div>

      {documents && documents.length === 1 && selectedTitle && (
        <p className="mt-3 text-sm text-neutral-600">{selectedTitle}</p>
      )}

      {documentsError && (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {documentsError}
        </p>
      )}

      {practiceError && (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {practiceError}
        </p>
      )}

      {practisingKey && (
        <p
          role="status"
          className="mt-6 flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-700"
        >
          <Spinner className="h-4 w-4" />
          Generating a {PRACTICE_QUESTION_COUNT}-question quiz{practisingName ? ` on ${practisingName}` : ""}.
          This can take a minute or more, please keep this page open.
        </p>
      )}

      {documents === null && !documentsError && (
        <div className="mt-8 space-y-3 animate-pulse" aria-busy="true" aria-label="Loading">
          <div className="h-24 rounded-2xl bg-neutral-200" />
          <div className="h-48 rounded-2xl bg-neutral-200" />
        </div>
      )}

      {documents && documents.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-6 py-16 text-center">
          <p className="text-sm font-medium text-neutral-900">
            No processed documents yet
          </p>
          <p className="mt-1 text-sm text-neutral-500">
            Upload a document and take a quiz to see your progress here.
          </p>
          <Link
            href="/dashboard/chat"
            className="mt-5 inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-500"
          >
            Go to Chat to upload
          </Link>
        </div>
      )}

      {selectedId && dataError && (
        <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center">
          <p role="alert" className="text-sm font-medium text-red-700">
            {dataError}
          </p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-4 inline-flex h-9 items-center rounded-lg border border-red-200 px-4 text-sm font-medium text-red-700 transition hover:bg-red-100"
          >
            Try again
          </button>
        </div>
      )}

      {selectedId && !ready && !dataError && (
        <div className="mt-8 space-y-3 animate-pulse" aria-busy="true" aria-label="Loading progress">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-2xl bg-neutral-200" />
            ))}
          </div>
          <div className="h-56 rounded-2xl bg-neutral-200" />
        </div>
      )}

      {ready && data && (
        <MasteryReport data={data} practisingKey={practisingKey} onPractice={handlePractice} />
      )}
    </div>
  );
}
