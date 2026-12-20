"use client";

import { Construction } from "lucide-react";

/**
 * A small pill badge indicating that the current page shows static/mock data
 * and is not yet connected to a live backend. Matches the visual style of
 * the Verified/Unverified pill in the chat UI.
 */
export default function PreviewBadge() {
  return (
    <span
      title="This page shows a UI preview with sample data — not connected to live backend yet"
      className="inline-flex items-center gap-1.5 font-mono text-[10px] px-2.5 py-1 rounded-full border border-primary/20 bg-primary/[0.08] text-primary/80 select-none whitespace-nowrap"
    >
      <Construction size={12} />
      Preview · UI demo only
    </span>
  );
}
