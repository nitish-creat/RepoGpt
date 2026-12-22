"use client";

import { useEffect, useMemo, useRef } from "react";
import { getSourceStatus } from "@/lib/api";

export const FAST_POLL_MS = 2000;
export const SLOW_POLL_MS = 5000;
export const BACKOFF_THRESHOLD_MS = 60000;

export function getPollingDelayMs(elapsedMs) {
  return elapsedMs >= BACKOFF_THRESHOLD_MS ? SLOW_POLL_MS : FAST_POLL_MS;
}

/**
 * Testable polling controller for in-flight (`pending` / `processing`) sources.
 * Schedules one single timer loop (no duplicate intervals), backs off from 2s to
 * 5s after 60s, pauses when tab is hidden, stops when all sources settle, and
 * emits onReady when a source transitions to `ready`.
 */
export function createSourcePoller({
  sourceIds,
  pollFn,
  onStatus,
  onReady,
  isHidden = () =>
    typeof document !== "undefined" ? Boolean(document.hidden) : false,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
}) {
  const activeIds = new Set(sourceIds);
  const startedAt = new Map();
  const initialNow = now();
  for (const id of activeIds) {
    startedAt.set(id, initialNow);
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
    if (stopped || activeIds.size === 0 || isHidden()) return;

    const currentTime = now();
    let oldestStart = currentTime;
    for (const id of activeIds) {
      const start = startedAt.get(id) ?? currentTime;
      if (start < oldestStart) oldestStart = start;
    }

    const delay = getPollingDelayMs(currentTime - oldestStart);
    timerId = setTimer(tick, delay);
  }

  async function tick() {
    timerId = null;
    if (stopped || activeIds.size === 0 || isHidden() || inFlight) return;

    inFlight = true;
    const idsToPoll = Array.from(activeIds);

    try {
      await Promise.all(
        idsToPoll.map(async (sid) => {
          if (stopped || !activeIds.has(sid)) return;
          try {
            const data = await pollFn(sid);
            if (stopped) return;
            onStatus?.(sid, data);
            if (data?.status === "ready" || data?.status === "failed") {
              activeIds.delete(sid);
              if (data.status === "ready") {
                onReady?.(sid, data);
              }
            }
          } catch {
            // Keep polling on transient errors unless caller/state changes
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
    } else if (activeIds.size > 0 && timerId === null && !inFlight) {
      scheduleNext();
    }
  }

  function start() {
    if (activeIds.size === 0) return;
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
    getActiveCount: () => activeIds.size,
  };
}

/**
 * React hook wrapping createSourcePoller for pending/processing notebook sources.
 */
export function useSourcePolling({
  sources,
  onStatusUpdate,
  onSourceReady,
  pollFn = getSourceStatus,
}) {
  const onStatusRef = useRef(onStatusUpdate);
  const onReadyRef = useRef(onSourceReady);
  const pollFnRef = useRef(pollFn);

  useEffect(() => {
    onStatusRef.current = onStatusUpdate;
    onReadyRef.current = onSourceReady;
    pollFnRef.current = pollFn;
  });

  const activeIdsKey = useMemo(() => {
    if (!Array.isArray(sources)) return "";
    return sources
      .filter((s) => s.status === "pending" || s.status === "processing")
      .map((s) => s.id)
      .sort()
      .join(",");
  }, [sources]);

  useEffect(() => {
    if (!activeIdsKey) return undefined;
    const ids = activeIdsKey.split(",").filter(Boolean);

    const poller = createSourcePoller({
      sourceIds: ids,
      pollFn: (sid) => pollFnRef.current(sid),
      onStatus: (sid, data) => onStatusRef.current?.(sid, data),
      onReady: (sid, data) => onReadyRef.current?.(sid, data),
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
  }, [activeIdsKey]);
}
