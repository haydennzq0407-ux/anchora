import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "./actions";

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
      <main style={{ padding: "40px" }}>
        <h1>Anchora Dashboard</h1>

        <p>Unable to load your profile.</p>

        <p>{profileError.message}</p>
      </main>
    );
  }

  return (
    <main style={{ padding: "40px" }}>
      <h1>Welcome to Anchora</h1>

      <h2>
        Hello, {profile.full_name || profile.username}
      </h2>

      <p>
        Username: {profile.username}
      </p>

      <p>
        Your AI-powered adaptive study assistant dashboard
        will be built here.
      </p>

      <form action={logout}>
        <button type="submit">
          Logout
        </button>
      </form>
    </main>
  );
}