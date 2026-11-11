"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import DocumentPicker from "./DocumentPicker";

type DocumentOption = { id: string; title: string };
type TopicPreview = { topic: string; mastery?: number; status?: string; answered?: number };

type OverviewData = {
  documentId: string;
  totals: { answered: number; accuracy: number | null };
  review: TopicPreview[];
  tentative: TopicPreview[];
  mastered: TopicPreview[];
  notPractised: { topic: string; topicId: string }[];
};

const statusLabel: Record<string, string> = {
  weak: "Review",
  learning: "Learning",
  insufficient_data: "Early result",
  mastered: "Mastered",
};

export default function StudyOverview() {
  const [documents, setDocuments] = useState<DocumentOption[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [data, setData] = useState<OverviewData | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      try {
        const supabase = createClient();
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) throw new Error("Please log in to view your study progress.");

        const { data: rows, error: queryError } = await supabase
          .from("documents")
          .select("id, title")
          .eq("user_id", user.id)
          .eq("processing_status", "processed")
          .order("created_at", { ascending: false });

        if (queryError) throw new Error("Unable to load your documents.");
        if (cancelled) return;

        const list: DocumentOption[] = rows ?? [];
        setDocuments(list);
        setSelectedId(list[0]?.id ?? "");
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load your documents.");
        }
      } finally {
        if (!cancelled) setDocumentsLoading(false);
      }
    }

    loadDocuments();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setData(null);
      return;
    }

    let cancelled = false;

    async function loadProgress() {
      setDataLoading(true);
      setError("");

      try {
        const response = await fetch(`/api/mastery?documentId=${selectedId}`);
        const result = await response.json().catch(() => null);

        if (!response.ok || !result?.success) {
          throw new Error(result?.error || "Unable to load your study progress.");
        }

        if (!cancelled) setData(result as OverviewData);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load your study progress.");
        }
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    }

    loadProgress();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const selectedTitle = documents.find((document) => document.id === selectedId)?.title;
  const topicGroup = data?.review.length
    ? { title: "Focus topics", topics: data.review.slice(0, 3) }
    : data?.tentative.length
      ? { title: "Topics to practise more", topics: data.tentative.slice(0, 3) }
      : data?.notPractised.length
        ? { title: "Topics not practised yet", topics: data.notPractised.slice(0, 3) }
        : data?.mastered.length
          ? { title: "Recently mastered topics", topics: data.mastered.slice(0, 3) }
          : null;

  return (
    <section className="mt-8 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900/50" aria-labelledby="study-overview-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="study-overview-title" className="text-base font-semibold text-neutral-900 dark:text-neutral-50">
            Study overview
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            A quick look at your recent answers and topics to focus on.
          </p>
        </div>
        {documents.length > 1 && (
          <DocumentPicker
            ariaLabel="Choose a document for the study overview"
            options={documents}
            value={selectedId}
            onChange={setSelectedId}
          />
        )}
      </div>

      {documentsLoading || dataLoading ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-4" aria-busy="true" aria-label="Loading study progress">
          {[0, 1, 2, 3].map((item) => <div key={item} className="h-20 animate-pulse rounded-xl bg-neutral-100 dark:bg-neutral-800" />)}
        </div>
      ) : error ? (
        <p role="alert" className="mt-4 text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : documents.length === 0 ? (
        <div className="mt-4 rounded-xl bg-neutral-50 px-4 py-5 dark:bg-neutral-800/50">
          <p className="text-sm text-neutral-600 dark:text-neutral-300">Upload a document in Chat and take a quiz to see your progress here.</p>
          <Link href="/dashboard/chat" className="mt-3 inline-flex text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            Go to Chat →
          </Link>
        </div>
      ) : data ? (
        <>
          {selectedTitle && <p className="mt-4 truncate text-xs font-medium text-neutral-500 dark:text-neutral-400">{selectedTitle}</p>}
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Answers", value: String(data.totals.answered) },
              { label: "Accuracy", value: data.totals.accuracy === null ? "–" : `${Math.round(data.totals.accuracy * 100)}%` },
              { label: "Focus topics", value: String(data.review.length) },
              { label: "Mastered", value: String(data.mastered.length) },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-neutral-50 px-3 py-3 dark:bg-neutral-800/50">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">{item.label}</p>
                <p className="mt-1 text-xl font-semibold text-neutral-900 dark:text-neutral-50">{item.value}</p>
              </div>
            ))}
          </div>

          {topicGroup ? (
            <div className="mt-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-50">{topicGroup.title}</h3>
                <Link href="/dashboard/progress" className="shrink-0 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                  Full progress →
                </Link>
              </div>
              <ul className="mt-2 divide-y divide-neutral-100 dark:divide-neutral-800">
                {topicGroup.topics.map((topic) => (
                  <li key={topic.topic} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate text-sm text-neutral-700 dark:text-neutral-300">{topic.topic}</span>
                    <span className="shrink-0 text-xs text-neutral-500 dark:text-neutral-400">
                      {topic.status ? statusLabel[topic.status] ?? topic.status : "Not practised"}
                      {typeof topic.mastery === "number" ? ` · ${Math.round(topic.mastery * 100)}%` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-5 text-sm text-neutral-500 dark:text-neutral-400">No topics are available for this document yet.</p>
          )}
        </>
      ) : null}
    </section>
  );
}
