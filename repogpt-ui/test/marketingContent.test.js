import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { REAL_NUMBERS } from "@/lib/marketingContent";

describe("REAL_NUMBERS parity with eval/results/latest.json", () => {
  const latestPath = path.resolve(
    process.cwd(),
    "../repogpt-backend/eval/results/latest.json"
  );

  it("assigns source paths to every number and marks timing entries measuredLocally", () => {
    for (const [key, entry] of Object.entries(REAL_NUMBERS)) {
      expect(entry.source, `${key} missing source`).toBeTypeOf("string");
      expect(entry.source.length).toBeGreaterThan(0);
    }

    for (const timeKey of [
      "retrievalLatencyP50",
      "e2eLatencyP50",
      "e2eLatencyP95",
      "sparseClone",
      "architectureAnalysis",
      "mindMapGeneration",
    ]) {
      expect(
        REAL_NUMBERS[timeKey].measuredLocally,
        `${timeKey} should carry measuredLocally: true`
      ).toBe(true);
    }
  });

  const maybeIt = fs.existsSync(latestPath) ? it : it.skip;

  maybeIt("matches hit@1, hit@3, MRR, and verified citation % from latest.json", () => {
    const raw = JSON.parse(fs.readFileSync(latestPath, "utf-8"));

    const expectedHit1 = Math.round(raw.retrieval_overall["hit@1"] * 1000) / 10;
    const expectedHit3 = Math.round(raw.retrieval_overall["hit@3"] * 1000) / 10;
    const expectedMrr = Math.round(raw.retrieval_overall.mrr * 1000) / 1000;
    const expectedVerified = Math.round(raw.citations.pct_verified * 10) / 10;

    expect(REAL_NUMBERS.retrievalHitAt1.value).toBe(expectedHit1);
    expect(REAL_NUMBERS.retrievalHitAt3.value).toBe(expectedHit3);
    expect(REAL_NUMBERS.retrievalMrr.value).toBe(expectedMrr);
    expect(REAL_NUMBERS.citationsVerified.value).toBe(expectedVerified);
    expect(REAL_NUMBERS.citationsVerified.totalChecked).toBe(
      raw.citations.total_citations
    );
    expect(REAL_NUMBERS.faithfulness.value).toBe(raw.judge.pct_faithful);
    expect(REAL_NUMBERS.correctness.value).toBe(raw.judge.pct_correct);
  });
});
