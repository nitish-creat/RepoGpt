import { describe, expect, it, vi } from "vitest";
import {
  ARTIFACT_BACKOFF_THRESHOLD_MS,
  ARTIFACT_FAST_POLL_MS,
  ARTIFACT_SLOW_POLL_MS,
  createArtifactPoller,
  getArtifactPollDelayMs,
} from "@/lib/useArtifactPolling";

describe("useArtifactPolling / createArtifactPoller", () => {
  it("uses 2s interval before 60s and backs off to 5s after 60s", () => {
    expect(getArtifactPollDelayMs(0)).toBe(ARTIFACT_FAST_POLL_MS);
    expect(getArtifactPollDelayMs(ARTIFACT_BACKOFF_THRESHOLD_MS - 1)).toBe(
      ARTIFACT_FAST_POLL_MS
    );
    expect(getArtifactPollDelayMs(ARTIFACT_BACKOFF_THRESHOLD_MS)).toBe(
      ARTIFACT_SLOW_POLL_MS
    );
  });

  it("uses a single timer, updates on poll, and stops when all kinds settle", async () => {
    let currentTime = 0;
    const scheduled = [];
    const cleared = [];
    let nextId = 1;

    const pollFn = vi.fn(async (kind) => {
      if (kind === "overview") return { kind, status: "ready" };
      return { kind, status: currentTime >= 60000 ? "ready" : "pending" };
    });
    const onUpdate = vi.fn();

    const poller = createArtifactPoller({
      kinds: ["overview", "questions"],
      pollFn,
      onUpdate,
      isHidden: () => false,
      now: () => currentTime,
      setTimer: (fn, ms) => {
        const id = nextId++;
        scheduled.push({ id, fn, ms });
        return id;
      },
      clearTimer: (id) => cleared.push(id),
    });

    poller.start();
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].ms).toBe(2000);

    // Tick 1: overview settles, questions stays pending
    await scheduled[0].fn();
    expect(onUpdate).toHaveBeenCalledWith("overview", { kind: "overview", status: "ready" });
    expect(poller.getActiveCount()).toBe(1);
    expect(scheduled).toHaveLength(2);
    expect(scheduled[1].ms).toBe(2000);

    // Advance past 60s -> next delay backs off to 5s while still pending
    currentTime = 65000;
    const pollFnPending = vi.fn(async () => ({ kind: "questions", status: "pending" }));
    const pollerBackoff = createArtifactPoller({
      kinds: ["questions"],
      pollFn: pollFnPending,
      onUpdate,
      isHidden: () => false,
      now: () => currentTime,
      setTimer: (fn, ms) => {
        const id = nextId++;
        scheduled.push({ id, fn, ms });
        return id;
      },
      clearTimer: (id) => cleared.push(id),
    });
    currentTime = 65000;
    pollerBackoff.start();
    // Advance internal clock past threshold and tick
    const backoffScheduled = [];
    let t = 0;
    const poller2 = createArtifactPoller({
      kinds: ["questions"],
      pollFn: vi.fn(async () => ({ kind: "questions", status: "pending" })),
      onUpdate: vi.fn(),
      isHidden: () => false,
      now: () => t,
      setTimer: (fn, ms) => {
        backoffScheduled.push({ fn, ms });
        return backoffScheduled.length;
      },
      clearTimer: () => {},
    });
    poller2.start();
    expect(backoffScheduled[0].ms).toBe(2000);
    t = 65000;
    await backoffScheduled[0].fn();
    expect(backoffScheduled[1].ms).toBe(5000);
    pollerBackoff.stop();
    poller2.stop();

    // Original poller settles cleanly with no extra timer
    await scheduled[1].fn();
    expect(poller.getActiveCount()).toBe(0);
    expect(scheduled).toHaveLength(3);
  });

  it("pauses when tab is hidden, resumes when visible, and stops cleanly on unmount", async () => {
    let hidden = false;
    const scheduled = [];
    const cleared = [];
    let nextId = 1;

    const poller = createArtifactPoller({
      kinds: ["overview"],
      pollFn: vi.fn(async () => ({ kind: "overview", status: "pending" })),
      onUpdate: vi.fn(),
      isHidden: () => hidden,
      now: () => 0,
      setTimer: (fn, ms) => {
        const id = nextId++;
        scheduled.push({ id, fn, ms });
        return id;
      },
      clearTimer: (id) => cleared.push(id),
    });

    poller.start();
    expect(scheduled).toHaveLength(1);

    hidden = true;
    poller.handleVisibilityChange();
    expect(cleared).toContain(1);

    hidden = false;
    poller.handleVisibilityChange();
    expect(scheduled).toHaveLength(2);

    poller.stop();
    expect(cleared).toContain(2);
  });
});
