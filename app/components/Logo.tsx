import Link from "next/link";

// Anchora's mark pairs a warm clay tile with an open book and a small spark.
export default function Logo({
  href = "/",
  compact = false,
}: {
  href?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label={compact ? "Anchora home" : undefined}
      className="inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight text-neutral-900"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 32 32"
        className="h-7 w-7 shrink-0"
        fill="none"
      >
        <rect width="32" height="32" rx="9" fill="#A94735" />
        <path
          d="M6.5 11.2c3.5-.9 6.6-.1 9.5 2.2 2.9-2.3 6-3.1 9.5-2.2v11c-3.5-.9-6.6-.1-9.5 2.2-2.9-2.3-6-3.1-9.5-2.2v-11Zm9.5 2.2v11"
          stroke="#FFF8EE"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M24.6 4.8c.35 2.1.85 2.6 2.9 2.95-2.05.35-2.55.85-2.9 2.95-.35-2.1-.85-2.6-2.9-2.95 2.05-.35 2.55-.85 2.9-2.95Z" fill="#F2C78D" />
      </svg>
      <span className={compact ? "sr-only" : "font-display text-lg"}>Anchora</span>
    </Link>
  );
}
