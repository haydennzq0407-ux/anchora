import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SemanticSearch from "./SemanticSearch";

export default async function DashboardContent() {
  // Create the Supabase server client
  const supabase = await createClient();

  // Check whether the current request has a valid authenticated user
  const { data, error } = await supabase.auth.getClaims();

  // If there is no valid authentication, go back to login
  if (error || !data?.claims) {
    redirect("/auth/login");
  }

  // Get the authenticated user's ID
  const userId = data.claims.sub;

  // Make sure the user ID exists
  if (!userId) {
    redirect("/auth/login");
  }

  // Get the user's profile from the database
  const {
    data: profile,
    error: profileError,
  } = await supabase
    .from("profiles")
    .select("username, full_name")
    .eq("id", userId)
    .single();

  // Show an error if the profile cannot be loaded
  if (profileError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 dark:border-red-900/50 dark:bg-red-950/40">
        <h1 className="text-lg font-semibold text-red-900 dark:text-red-200">
          Unable to load your profile
        </h1>
        <p className="mt-1 text-sm text-red-700 dark:text-red-300">
          {profileError.message}
        </p>
      </div>
    );
  }

  const name = profile.full_name || profile.username;

  return (
    <div>
      <p className="text-sm text-neutral-500 dark:text-neutral-400">
        @{profile.username}
      </p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
        Hello, {name}
      </h1>
      <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
        Your AI-powered adaptive study assistant.
      </p>

      <SemanticSearch />

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Link
          href="/dashboard/upload"
          className="group rounded-2xl border border-neutral-200 bg-white p-6 transition hover:border-neutral-300 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white dark:bg-indigo-500 dark:text-white">
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="M17 8l-5-5-5 5" />
              <path d="M12 3v12" />
            </svg>
          </div>
          <h2 className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-neutral-900 dark:text-neutral-50">
            Upload a document
            <span className="transition group-hover:translate-x-0.5" aria-hidden="true">→</span>
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Add a new PDF to your study library.
          </p>
        </Link>

        <Link
          href="/dashboard/documents"
          className="group rounded-2xl border border-neutral-200 bg-white p-6 transition hover:border-neutral-300 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M8 13h8M8 17h5" />
            </svg>
          </div>
          <h2 className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-neutral-900 dark:text-neutral-50">
            My documents
            <span className="transition group-hover:translate-x-0.5" aria-hidden="true">→</span>
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            View, process and manage your uploads.
          </p>
        </Link>

        {[
          { title: "Quizzes", text: "Practice questions from your materials." },
          { title: "Ask questions", text: "Chat with your study documents." },
        ].map((item) => (
          <div
            key={item.title}
            className="rounded-2xl border border-dashed border-neutral-200 p-6 dark:border-neutral-800"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-neutral-400 dark:text-neutral-500">
                {item.title}
              </h2>
              <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                Coming soon
              </span>
            </div>
            <p className="mt-1 text-sm text-neutral-400 dark:text-neutral-500">
              {item.text}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
