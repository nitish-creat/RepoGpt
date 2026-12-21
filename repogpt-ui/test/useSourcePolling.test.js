import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BACKOFF_THRESHOLD_MS,
  FAST_POLL_MS,
  SLOW_POLL_MS,
  createSourcePoller,
  getPollingDelayMs,
} from "@/lib/useSourcePolling";

describe("useSourcePolling / createSourcePoller", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses 2s interval initially and backs off to 5s after 60s", () => {
    expect(getPollingDelayMs(0)).toBe(FAST_POLL_MS);
    expect(getPollingDelayMs(59999)).toBe(FAST_POLL_MS);
    expect(getPollingDelayMs(BACKOFF_THRESHOLD_MS)).toBe(SLOW_POLL_MS);
  });

  it("polls at 2s, backs off to 5s after 60s, and calls onReady when ready", async () => {
    let elapsed = 0;
    const pollFn = vi
      .fn()
      .mockResolvedValueOnce({ status: "processing", progress: 40 })
      .mockResolvedValueOnce({ status: "processing", progress: 80 })
      .mockResolvedValueOnce({ status: "ready", progress: 100, stats: { chunks: 12 } });
    const onStatus = vi.fn();
    const onReady = vi.fn();

    const poller = createSourcePoller({
      sourceIds: ["src-1"],
      pollFn,
      onStatus,
      onReady,
      now: () => elapsed,
    });

    poller.start();
    expect(pollFn).not.toHaveBeenCalled();

    // First 2s tick
    elapsed = 2000;
    await vi.advanceTimersByTimeAsync(2000);
    expect(pollFn).toHaveBeenCalledTimes(1);
    expect(onStatus).toHaveBeenCalledWith("src-1", { status: "processing", progress: 40 });

    // Simulate >60s elapsed -> backs off to 5s interval
    elapsed = 62000;
    await vi.advanceTimersByTimeAsync(2000);
    expect(pollFn).toHaveBeenCalledTimes(2);
    expect(onReady).not.toHaveBeenCalled();

    // At 2s after >60s backoff, should NOT have fired yet
    await vi.advanceTimersByTimeAsync(2000);
    expect(pollFn).toHaveBeenCalledTimes(2);

    // At 5s total -> fires and settles on ready
    await vi.advanceTimersByTimeAsync(3000);
    expect(pollFn).toHaveBeenCalledTimes(3);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(poller.getActiveCount()).toBe(0);

    // No further polling once ready
    await vi.advanceTimersByTimeAsync(10000);
    expect(pollFn).toHaveBeenCalledTimes(3);
  });

  it("stops on failed status, respects tab hidden/visible, and cleans up on stop", async () => {
    let hidden = false;
    const pollFn = vi.fn().mockResolvedValue({ status: "processing", progress: 20 });
    const onStatus = vi.fn();

    const poller = createSourcePoller({
      sourceIds: ["src-1"],
      pollFn,
      onStatus,
      isHidden: () => hidden,
    });

    poller.start();

    // Tab goes hidden before timer fires
    hidden = true;
    poller.handleVisibilityChange();
    await vi.advanceTimersByTimeAsync(10000);
    expect(pollFn).not.toHaveBeenCalled();

    // Tab becomes visible again -> resumes
    hidden = false;
    poller.handleVisibilityChange();
    await vi.advanceTimersByTimeAsync(2000);
    expect(pollFn).toHaveBeenCalledTimes(1);

    // Cleanup on stop prevents future timers
    poller.stop();
    await vi.advanceTimersByTimeAsync(10000);
    expect(pollFn).toHaveBeenCalledTimes(1);
  });

  it("stops polling immediately on failed terminal status without firing onReady", async () => {
    const pollFn = vi.fn().mockResolvedValueOnce({ status: "failed", progress: 30, error: "Clone failed" });
    const onStatus = vi.fn();
    const onReady = vi.fn();

    const poller = createSourcePoller({
      sourceIds: ["src-fail"],
      pollFn,
      onStatus,
      onReady,
    });

    poller.start();
    await vi.advanceTimersByTimeAsync(2000);
    expect(onStatus).toHaveBeenCalledWith("src-fail", { status: "failed", progress: 30, error: "Clone failed" });
    expect(onReady).not.toHaveBeenCalled();
    expect(poller.getActiveCount()).toBe(0);
  });
});
