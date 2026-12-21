"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import NotebooksView from "@/components/notebooks/NotebooksView";

function NotebooksPageInner() {
  const searchParams = useSearchParams();
  const initialOpenCreate = searchParams.get("create") === "1";
  return <NotebooksView initialOpenCreate={initialOpenCreate} />;
}

export default function NotebooksPage() {
  return (
    <Suspense fallback={null}>
      <NotebooksPageInner />
    </Suspense>
  );
}
