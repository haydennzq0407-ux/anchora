import Link from "next/link";

export default function Home() {
  return (
    <main>
      <h1>Anchora</h1>

      <p>
        An AI-Powered Adaptive Study Assistant
      </p>

      <p>
        Upload your study materials, generate quizzes,
        ask questions, and improve your weak topics.
      </p>

      <div>
        <Link href="/auth/login">
          Login
        </Link>

        {" | "}

        <Link href="/auth/register">
          Register
        </Link>
      </div>
    </main>
  );
}