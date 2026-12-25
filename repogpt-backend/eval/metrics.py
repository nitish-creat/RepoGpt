"""Pure, deterministic evaluation metrics for RepoGPT RAG benchmarks."""

import json
import math
import re
from typing import Any, Optional

REFUSAL_PATTERNS = (
    r"\bnot (?:found|mentioned|present|available|stated|included|contained|covered)\b",
    r"\bdon'?t (?:have|see|find)\b",
    r"\bdo not (?:have|see|find)\b",
    r"\bno (?:information|mention|details?|evidence|reference|record)\b",
    r"\bcannot (?:answer|find|determine|confirm)\b",
    r"\bcan'?t (?:answer|find|determine|confirm)\b",
    r"\bnone of (?:the|these) sources\b",
    r"\bnot in (?:the |these )?(?:provided |retrieved )?(?:sources|context|documents?|repo|repository)\b",
    r"\binsufficient information\b",
    r"\bunable to find\b",
)
_REFUSAL_RE = re.compile("|".join(REFUSAL_PATTERNS), flags=re.IGNORECASE)


def normalize_eval_path(path: str) -> str:
    return (path or "").replace("\\", "/").lstrip("./").strip().lower()


def _matches_gold(retrieved_path: str, gold_files: list[str]) -> bool:
    ret_norm = normalize_eval_path(retrieved_path)
    if not ret_norm:
        return False
    for gf in gold_files or []:
        g_norm = normalize_eval_path(gf)
        if not g_norm:
            continue
        if ret_norm == g_norm or ret_norm.endswith("/" + g_norm) or g_norm.endswith("/" + ret_norm):
            return True
    return False


def hit_at_k(retrieved_paths: list[str], gold_files: list[str], k: int) -> float:
    """Returns 1.0 if any gold file appears in the top-k retrieved paths, else 0.0."""
    if k <= 0 or not gold_files:
        return 0.0
    for path in (retrieved_paths or [])[:k]:
        if _matches_gold(path, gold_files):
            return 1.0
    return 0.0


def reciprocal_rank(retrieved_paths: list[str], gold_files: list[str]) -> float:
    """Returns 1 / rank (1-indexed) of the first retrieved gold file, else 0.0."""
    if not gold_files:
        return 0.0
    for rank, path in enumerate(retrieved_paths or [], start=1):
        if _matches_gold(path, gold_files):
            return 1.0 / rank
    return 0.0


def aggregate_retrieval_metrics(
    records: list[dict[str, Any]],
    ks: tuple[int, ...] = (1, 3, 5, 8),
) -> dict[str, Any]:
    """Aggregates hit@k and MRR over records having non-empty `gold_files`."""
    eligible = [r for r in records if r.get("gold_files")]
    n = len(eligible)
    if n == 0:
        out: dict[str, Any] = {"count": 0, "mrr": 0.0}
        for k in ks:
            out[f"hit@{k}"] = 0.0
        return out

    out = {
        "count": n,
        "mrr": round(
            sum(reciprocal_rank(r.get("retrieved_files", []), r["gold_files"]) for r in eligible) / n,
            4,
        ),
    }
    for k in ks:
        out[f"hit@{k}"] = round(
            sum(hit_at_k(r.get("retrieved_files", []), r["gold_files"], k) for r in eligible) / n,
            4,
        )
    return out


def aggregate_citation_metrics(records: list[dict[str, Any]]) -> dict[str, Any]:
    """Computes % verified / exists / fabricated citations and % answers with >=1 verified."""
    total_citations = 0
    counts = {"verified": 0, "exists": 0, "fabricated": 0}
    answers_with_verified = 0
    answers_with_fabricated = 0
    n = len(records)

    for rec in records:
        cits = rec.get("citations") or []
        has_ver = False
        has_fab = False
        for c in cits:
            tier = str(c.get("tier") or ("verified" if c.get("verified") else "fabricated")).lower()
            if tier not in counts:
                tier = "fabricated"
            counts[tier] += 1
            total_citations += 1
            if tier == "verified":
                has_ver = True
            elif tier == "fabricated":
                has_fab = True
        if has_ver:
            answers_with_verified += 1
        if has_fab:
            answers_with_fabricated += 1

    denom = max(1, total_citations)
    ans_denom = max(1, n)
    return {
        "answers": n,
        "total_citations": total_citations,
        "pct_verified": round(100.0 * counts["verified"] / denom, 2) if total_citations else 0.0,
        "pct_exists": round(100.0 * counts["exists"] / denom, 2) if total_citations else 0.0,
        "pct_fabricated": round(100.0 * counts["fabricated"] / denom, 2) if total_citations else 0.0,
        "pct_answers_with_verified": round(100.0 * answers_with_verified / ans_denom, 2) if n else 0.0,
        "pct_answers_with_fabricated": round(100.0 * answers_with_fabricated / ans_denom, 2) if n else 0.0,
    }


def looks_like_refusal(answer_text: str) -> bool:
    """Keyword heuristic detecting whether an answer declines an unanswerable question."""
    return bool(_REFUSAL_RE.search(answer_text or ""))


def parse_judge_json(raw_text: str) -> Optional[dict[str, Any]]:
    """Parses strict LLM-as-judge JSON `{faithful: bool, correct: bool, reason: str}`."""
    text = (raw_text or "").strip()
    if not text:
        return None
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, flags=re.IGNORECASE)
    if fenced:
        cand = fenced.group(1).strip()
        if cand.startswith("{"):
            text = cand
    start = text.find("{")
    if start == -1:
        return None
    try:
        obj, _ = json.JSONDecoder().raw_decode(text, idx=start)
    except json.JSONDecodeError:
        return None
    if not isinstance(obj, dict):
        return None
    if not isinstance(obj.get("faithful"), bool) or not isinstance(obj.get("correct"), bool):
        return None
    return {
        "faithful": obj["faithful"],
        "correct": obj["correct"],
        "reason": str(obj.get("reason") or "")[:240],
    }


def percentile(values: list[float], pct: float) -> float:
    """Linear-interpolated percentile helper returning 0.0 on empty lists."""
    if not values:
        return 0.0
    xs = sorted(float(v) for v in values)
    if len(xs) == 1:
        return round(xs[0], 2)
    rank = (max(0.0, min(100.0, pct)) / 100.0) * (len(xs) - 1)
    lo = int(math.floor(rank))
    hi = int(math.ceil(rank))
    if lo == hi:
        return round(xs[lo], 2)
    frac = rank - lo
    return round(xs[lo] + frac * (xs[hi] - xs[lo]), 2)


def summarize_latencies(retrieval_ms: list[float], e2e_s: list[float]) -> dict[str, float]:
    return {
        "retrieval_p50_ms": percentile(retrieval_ms, 50),
        "retrieval_p95_ms": percentile(retrieval_ms, 95),
        "e2e_p50_s": percentile(e2e_s, 50),
        "e2e_p95_s": percentile(e2e_s, 95),
    }
