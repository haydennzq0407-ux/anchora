"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  // Stores form input values
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Stores loading and error/success messages
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  // Allows us to redirect the user after registration
  const router = useRouter();

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    // Prevent the browser from refreshing the page
    event.preventDefault();

    setLoading(true);
    setMessage("");

    // Create the Supabase browser client
    const supabase = createClient();

    // Send registration request to Supabase Auth
    const { data, error } = await supabase.auth.signUp({
      email,
      password,

      // Extra information stored in user metadata
      options: {
        data: {
          username,
          full_name: fullName,
        },
      },
    });

    // Stop loading
    setLoading(false);

    // Handle Supabase error
    if (error) {
      setMessage(error.message);
      return;
    }

    // If Supabase immediately creates a session,
    // go directly to the dashboard.
    if (data.session) {
      router.push("/dashboard");
      router.refresh();
      return;
    }

    // If email confirmation is enabled,
    // the user needs to check their email first.
    setMessage(
      "Registration successful. Please check your email to confirm your account."
    );
  }

  return (
    <main>
      <h1>Register</h1>

      <form onSubmit={handleRegister}>
        <div>
          <label htmlFor="username">Username</label>

          <input
            id="username"
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="fullName">Full Name</label>

          <input
            id="fullName"
            type="text"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            required
          />
        </div>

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
            minLength={6}
            required
          />
        </div>

        <button type="submit" disabled={loading}>
          {loading ? "Creating account..." : "Register"}
        </button>
      </form>

      {message && <p>{message}</p>}

      <p>
        Already have an account?{" "}
        <Link href="/auth/login">
          Login
        </Link>
      </p>
    </main>
  );
}