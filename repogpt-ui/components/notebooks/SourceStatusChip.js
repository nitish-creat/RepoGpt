"use client";

import { AlertCircle, CheckCircle2, Clock, Loader2 } from "lucide-react";

const STATUS_STYLES = {
  pending: {
    label: "Queued",
    classes: "bg-amber-500/15 text-amber-300 border-amber-400/30",
    Icon: Clock,
    spin: false,
  },
  processing: {
    label: "Processing",
    classes: "bg-secondary/15 text-secondary border-secondary/35",
    Icon: Loader2,
    spin: true,
  },
  ready: {
    label: "Ready",
    classes: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
    Icon: CheckCircle2,
    spin: false,
  },
  failed: {
    label: "Failed",
    classes: "bg-error/15 text-error border-error/35",
    Icon: AlertCircle,
    spin: false,
  },
};

export default function SourceStatusChip({
  status,
  stage,
  progress,
  queuedPosition,
}) {
  const key = status || "pending";
  const cfg = STATUS_STYLES[key] || STATUS_STYLES.pending;
  const Icon = cfg.Icon;

  let text = cfg.label;
  if (key === "pending") {
    const posNum = Number(queuedPosition);
    text = Number.isFinite(posNum) && posNum > 0 ? `Queued (#${posNum})` : "Queued";
  } else if (key === "processing") {
    const hasPct =
      progress !== undefined &&
      progress !== null &&
      Number.isFinite(Number(progress));
    const pctStr = hasPct ? `${Math.max(0, Math.min(100, Math.round(Number(progress))))}%` : null;
    if (stage && pctStr) {
      text = `Processing (${stage}, ${pctStr})`;
    } else if (stage) {
      text = `Processing (${stage})`;
    } else if (pctStr) {
      text = `Processing (${pctStr})`;
    }
  }

  return (
    <span
      data-status={key}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-mono border ${cfg.classes}`}
    >
      <Icon
        size={12}
        className={cfg.spin ? "animate-spin" : ""}
        aria-hidden="true"
      />
      <span>{text}</span>
    </span>
  );
}
