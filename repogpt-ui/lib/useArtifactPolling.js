"use client";

import { useEffect, useMemo, useRef } from "react";
import { getArtifact } from "@/lib/api";

export const ARTIFACT_FAST_POLL_MS = 2000;
export const ARTIFACT_SLOW_POLL_MS = 5000;
export const ARTIFACT_BACKOFF_THRESHOLD_MS = 60000;

export function getArtifactPollDelayMs(elapsedMs) {
  return elapsedMs >= ARTIFACT_BACKOFF_THRESHOLD_MS
    ? ARTIFACT_SLOW_POLL_MS
    : ARTIFACT_FAST_POLL_MS;
}

/**
 * Testable polling controller for in-flight (`pending`) notebook artifacts.
 * Uses a single timer loop (no duplicate intervals), backs off 2s -> 5s after 60s,
 * pauses when tab is hidden, and stops when every kind settles or on unmount.
 */
export function createArtifactPoller({
  kinds,
  pollFn,
  onUpdate,
  isHidden = () =>
    typeof document !== "undefined" ? Boolean(document.hidden) : false,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
}) {
  const activeKinds = new Set(kinds);
  const startedAt = new Map();
  const initialNow = now();
  for (const kind of activeKinds) {
    startedAt.set(kind, initialNow);
  }

  let timerId = null;
  let stopped = false;
  let inFlight = false;

  function clearScheduled() {
    if (timerId !== null) {
      clearTimer(timerId);
      timerId = null;
    }
  }

  function scheduleNext() {
    clearScheduled();
    if (stopped || activeKinds.size === 0 || isHidden()) return;

    const currentTime = now();
    let oldestStart = currentTime;
    for (const kind of activeKinds) {
      const s = startedAt.get(kind) ?? currentTime;
      if (s < oldestStart) oldestStart = s;
    }
    timerId = setTimer(tick, getArtifactPollDelayMs(currentTime - oldestStart));
  }

  async function tick() {
    timerId = null;
    if (stopped || activeKinds.size === 0 || isHidden() || inFlight) return;

    inFlight = true;
    const kindsToPoll = Array.from(activeKinds);
    try {
      await Promise.all(
        kindsToPoll.map(async (kind) => {
          if (stopped || !activeKinds.has(kind)) return;
          try {
            const data = await pollFn(kind);
            if (stopped) return;
            onUpdate?.(kind, data);
            if (data?.status && data.status !== "pending") {
              activeKinds.delete(kind);
            }
          } catch {
            // Keep polling on transient errors
          }
        })
      );
    } finally {
      inFlight = false;
      scheduleNext();
    }
  }

  function handleVisibilityChange() {
    if (stopped) return;
    if (isHidden()) {
      clearScheduled();
    } else if (activeKinds.size > 0 && timerId === null && !inFlight) {
      scheduleNext();
    }
  }

  function start() {
    if (activeKinds.size === 0) return;
    scheduleNext();
  }

  function stop() {
    stopped = true;
    clearScheduled();
  }

  return {
    start,
    stop,
    tick,
    handleVisibilityChange,
    getActiveCount: () => activeKinds.size,
  };
}

/**
 * React hook wrapping createArtifactPoller for pending notebook artifacts.
 */
export function useArtifactPolling({
  notebookId,
  artifacts,
  onArtifactUpdate,
  pollFn = getArtifact,
  architectureSourceId = null,
}) {
  const onUpdateRef = useRef(onArtifactUpdate);
  const pollFnRef = useRef(pollFn);
  const archSourceIdRef = useRef(architectureSourceId);

  useEffect(() => {
    onUpdateRef.current = onArtifactUpdate;
    pollFnRef.current = pollFn;
    archSourceIdRef.current = architectureSourceId;
  });

  const pendingKey = useMemo(() => {
    if (!artifacts || typeof artifacts !== "object") return "";
    return Object.entries(artifacts)
      .filter(([, val]) => val?.status === "pending")
      .map(([kind]) => kind)
      .sort()
      .join(",");
  }, [artifacts]);

  useEffect(() => {
    if (!notebookId || !pendingKey) return undefined;
    const kinds = pendingKey.split(",").filter(Boolean);

    const poller = createArtifactPoller({
      kinds,
      pollFn: (kind) =>
        kind === "architecture"
          ? pollFnRef.current(notebookId, kind, archSourceIdRef.current)
          : pollFnRef.current(notebookId, kind),
      onUpdate: (kind, data) => onUpdateRef.current?.(kind, data),
    });

    poller.start();

    const onVisibility = () => poller.handleVisibilityChange();
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }

    return () => {
      poller.stop();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  }, [notebookId, pendingKey]);
}
