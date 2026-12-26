"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { checkBackendHealth } from "@/lib/api";

/**
 * Monitors slow initial requests (>4s) and transient cold-start failures
 * (network error / 502 / 503 / 504) on free-tier hosts like HF Spaces,
 * polling `/health` until the backend is awake and automatically retrying.
 */
export function useBackendWakeMonitor({ activeFailure = false, isLoading = false, onWake } = {}) {
  const [slowWarmup, setSlowWarmup] = useState(false);
  const [checking, setChecking] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const onWakeRef = useRef(onWake);

  useEffect(() => {
    onWakeRef.current = onWake;
  }, [onWake]);

  useEffect(() => {
    if (!isLoading) {
      const raf = requestAnimationFrame(() => setSlowWarmup(false));
      return () => cancelAnimationFrame(raf);
    }
    const timer = setTimeout(() => setSlowWarmup(true), 4000);
    return () => clearTimeout(timer);
  }, [isLoading]);

  useEffect(() => {
    if (!activeFailure) {
      const raf = requestAnimationFrame(() => {
        setChecking(false);
        setTimedOut(false);
      });
      return () => cancelAnimationFrame(raf);
    }

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 15; // 15 * 4s = ~60s wake window
    let intervalId = null;

    async function probe() {
      if (cancelled) return;
      attempts += 1;
      setChecking(true);
      const { ok } = await checkBackendHealth();
      if (cancelled) return;
      if (ok) {
        setChecking(false);
        setTimedOut(false);
        if (intervalId) clearInterval(intervalId);
        onWakeRef.current?.();
        return;
      }
      if (attempts >= maxAttempts) {
        setChecking(false);
        setTimedOut(true);
        if (intervalId) clearInterval(intervalId);
      }
    }

    probe();
    intervalId = setInterval(probe, 4000);

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
    };
  }, [activeFailure]);

  const manualCheck = async () => {
    setTimedOut(false);
    setChecking(true);
    const { ok } = await checkBackendHealth();
    setChecking(false);
    if (ok) {
      onWakeRef.current?.();
    } else {
      onWakeRef.current?.();
    }
  };

  return {
    visible: Boolean(activeFailure || (isLoading && slowWarmup)),
    wakingFromError: Boolean(activeFailure),
    checking,
    timedOut,
    retryNow: manualCheck,
  };
}

export default function BackendWakeBanner({
  visible,
  checking = false,
  timedOut = false,
  onRetry,
}) {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-6 rounded-2xl border border-secondary/25 bg-[#15181D]/85 backdrop-blur-md px-4 py-3.5 text-sm text-[#F4F4F5] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start sm:items-center gap-3">
        <div className="w-8 h-8 rounded-xl bg-secondary/15 border border-secondary/25 flex items-center justify-center shrink-0 text-secondary">
          {checking || !timedOut ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles size={16} aria-hidden="true" />
          )}
        </div>
        <div>
          <p className="font-medium text-white">
            {timedOut
              ? "Backend is still starting up"
              : "Backend is waking up from sleep…"}
          </p>
          <p className="text-xs text-[#D4D4D8]/85 mt-0.5">
            Free-tier Spaces pause after inactivity; the first request can take up to ~60s.
          </p>
        </div>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={checking}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white transition-colors shrink-0 disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          <RefreshCw size={13} aria-hidden="true" />
          <span>{checking ? "Checking…" : "Retry now"}</span>
        </button>
      )}
    </div>
  );
}
