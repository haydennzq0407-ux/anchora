"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  // Stores login form values
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Stores UI state
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  // Used for page navigation
  const router = useRouter();

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setMessage("");

    // Create browser Supabase client
    const supabase = createClient();

    // Try to sign in with email and password
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    // Login failed
    if (error) {
      setMessage(error.message);
      return;
    }

    // Login successful
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main>
      <h1>Login</h1>

      <form onSubmit={handleLogin}>
        <div>
          <label htmlFor="email">Email</label>

          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="password">Password</label>

          <input
            id="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>

        <button type="submit" disabled={loading}>
          {loading ? "Logging in..." : "Login"}
        </button>
      </form>

      {message && <p>{message}</p>}

      <p>
        Don't have an account?{" "}
        <Link href="/auth/register">
          Register
        </Link>
      </p>
    </main>
  );
}