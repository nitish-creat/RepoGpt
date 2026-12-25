# RepoGPT RAG Evaluation Results

- **Run timestamp (UTC):** `2026-12-25T09:47:26.729781+00:00`
- **Embedding:** `all-mpnet-base-v2` (device: `cuda`)
- **LLM provider:** `gemini`
- **Datasets:** `repogpt_self` (25), `docs_set` (10), `unanswerable` (8)
- **Config:** `baseline`

## 1. Retrieval Metrics (Baseline `top_k=8`)

| Split | N | hit@1 | hit@3 | hit@5 | hit@8 | MRR |
|---|---:|---:|---:|---:|---:|---:|
| Overall (answerable) | 35 | 0.800 | 0.886 | 0.886 | 0.886 | 0.838 |
| `repogpt_self` | 25 | 0.720 | 0.840 | 0.840 | 0.840 | 0.773 |
| `docs_set` | 10 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 |

## 2. Citation Quality & LLM-as-Judge

| Metric | Value |
|---|---:|
| Total citations | 198 |
| % verified (in retrieved chunks) | 99.5% |
| % exists (in `source_files` / adjacent span) | 0.5% |
| % fabricated | 0.0% |
| % answers with >=1 verified citation | 100.0% |
| Judge calls used / cap | 43 / 60 |
| Faithful (answerable subset) | 82.9% |
| Correct (answerable subset) | 80.0% |

> **Caveat:** Faithfulness and correctness are scored by an LLM-as-judge (`gemini`), not human annotators.

## 3. Hallucination Test (`unanswerable`)

| Metric | Value |
|---|---:|
| Questions tested | 8 |
| % correctly refused (keyword heuristic) | 75.0% |
| % correctly refused (judge, if run) | 100.0% |
| % with fabricated citations | 12.5% |

## 4. Retrieval Ablations (Cached Query Vectors, No Judge)

| Config | hit@1 | hit@3 | hit@5 | hit@8 | MRR |
|---|---:|---:|---:|---:|---:|
| `baseline` | 0.800 | 0.886 | 0.886 | 0.886 | 0.838 |
| `no_source_routing` | 0.800 | 0.886 | 0.886 | 0.886 | 0.838 |
| `no_rerank_boosts` | 0.657 | 0.800 | 0.829 | 0.829 | 0.726 |
| `no_source_diversity` | 0.800 | 0.886 | 0.886 | 0.914 | 0.842 |
| `top_k_4` | 0.800 | 0.857 | 0.857 | 0.857 | 0.829 |
| `top_k_12` | 0.800 | 0.886 | 0.886 | 0.886 | 0.838 |

## 5. Latency

| Metric | Value |
|---|---:|
| Retrieval p50 | 773.8 ms |
| Retrieval p95 | 1000.0 ms |
| End-to-end p50 | 4.60 s |
| End-to-end p95 | 12.83 s |

## 6. Findings and Next Improvements

- **Rerank boosts matter most:** disabling `enable_rerank_boosts` dropped `hit@1` from `0.800` to `0.657` (`-14.3 pts`) and `MRR` from `0.838` to `0.726` (`-0.112`), validating the code-vs-doc filter, raw-block penalty, and number-match boost.
- **Diversity cap tradeoff:** disabling `enable_source_diversity` bumped `hit@8` from `0.886` to `0.914` (`MRR 0.838 -> 0.842`) on this repo-heavy mix (`25` repo vs `10` doc), showing the honest slot-reservation tradeoff vs ensuring tiny docs aren't drowned out on multi-source notebooks.
- **Saturation at `top_k=8`:** `top_k_4` lowered `hit@3` (`0.857`), while `top_k_12` matched `top_k_8` identically across all metrics.
- **Document vs code gap:** `docs_set` hit `1.000` on every metric while `repogpt_self` hit `0.720 @1 / 0.840 @3` — missed code items point to exact identifier/config lookups where hybrid BM25 + dense vector fusion (RRF) and a cross-encoder reranker would help most.
- **Hallucination & refusal citation quirk:** the judge scored `100.0%` refusal on unanswerable questions (`75.0%` keyword heuristic), yet `1/8` (`un-03`, `12.5%`) attached a fabricated citation tag while refusing. Suppressing `[source: ...]` brackets on refusal responses in the prompt would drive that toward `0%`.
- **Latency:** dense `pgvector` retrieval stayed tight (`p50 = 773.8 ms`, `p95 = 1000.0 ms`); free-tier Gemini latency variance dominated end-to-end `p95` (`12.83 s`, with occasional `~65 s` spikes).

## 7. Limitations & How to Rerun

- Evaluation runs against a temporary notebook that is deleted in `finally:` (`0` rows left in Supabase).
- Re-run locally from `repogpt-backend/`:
  ```powershell
  .\venv\Scripts\python.exe -m eval.run_eval --limit 5 --skip-judge
  .\venv\Scripts\python.exe -m eval.run_eval
  ```
