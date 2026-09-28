import { Suspense } from "react";
import DashboardContent from "./DashboardContent";

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main style={{ padding: "40px" }}>
          <h1>Loading Anchora...</h1>
          <p>Please wait while we load your dashboard.</p>
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}