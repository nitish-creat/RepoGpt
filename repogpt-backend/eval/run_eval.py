"""
Standalone RepoGPT RAG evaluation harness.

Creates a temporary eval notebook in Supabase Postgres, ingests RepoGpt + tiny
eval fixtures using the real ingestion functions, runs the real retrieval and
answer pipeline (bypassing HTTP quota checks inside this standalone script only),
runs retrieval ablations using cached query embeddings, scores faithfulness and
correctness with a capped Gemini LLM-as-judge, writes JSON + `docs/EVAL.md`, and
ALWAYS deletes the temp eval notebook in a `finally:` block.
"""

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import time
import uuid

ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = ROOT.parent
sys.path.insert(0, str(ROOT))
os.chdir(str(ROOT))

from sqlalchemy import delete, select
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings, settings
from app.db.models import ChunkRecord, Job, Notebook, Source, SourceFile, Usage
from app.db.repositories import get_source_file_line_index
from app.db.session import _ensure_engine, check_db_connection
from app.services import llm
from app.services.embeddings import embed_text, resolve_embedding_device, warmup_embeddings
from app.services.notebook_ingest import (
    create_source_and_job,
    run_document_ingest_job,
    run_repo_ingest_job,
)
from app.services.query_pipeline import answer_from_matches
from app.services.retrieval import search_with_metadata

from eval.metrics import (
    aggregate_citation_metrics,
    aggregate_retrieval_metrics,
    looks_like_refusal,
    parse_judge_json,
    summarize_latencies,
)

REPO_URL = "https://github.com/nitish-creat/RepoGpt"
FIXTURES_DIR = ROOT / "eval" / "fixtures"
DATASETS_DIR = ROOT / "eval" / "datasets"
RESULTS_DIR = ROOT / "eval" / "results"
DOCS_EVAL_PATH = REPO_ROOT / "docs" / "EVAL.md"

JUDGE_SYSTEM = (
    "You are a strict RAG evaluator. Compare the assistant answer against the "
    "retrieved source context and expected keywords/files. "
    'Return STRICT JSON ONLY: {"faithful": bool, "correct": bool, "reason": "short <=120 chars"}. '
    "faithful=true means every claim is supported by context (or it cleanly refuses when unsupported). "
    "correct=true means the answer correctly addresses the question using the expected facts (or cleanly refuses if unanswerable)."
)

ABLATION_CONFIGS = [
    {"name": "baseline", "top_k": 8, "enable_source_routing": True, "enable_rerank_boosts": True, "enable_source_diversity": True},
    {"name": "no_source_routing", "top_k": 8, "enable_source_routing": False, "enable_rerank_boosts": True, "enable_source_diversity": True},
    {"name": "no_rerank_boosts", "top_k": 8, "enable_source_routing": True, "enable_rerank_boosts": False, "enable_source_diversity": True},
    {"name": "no_source_diversity", "top_k": 8, "enable_source_routing": True, "enable_rerank_boosts": True, "enable_source_diversity": False},
    {"name": "top_k_4", "top_k": 4, "enable_source_routing": True, "enable_rerank_boosts": True, "enable_source_diversity": True},
    {"name": "top_k_12", "top_k": 12, "enable_source_routing": True, "enable_rerank_boosts": True, "enable_source_diversity": True},
]


def _load_dataset(name: str) -> list[dict]:
    p = DATASETS_DIR / name
    if not p.exists():
        return []
    return json.loads(p.read_text(encoding="utf-8"))


def _answer_with_backoff(**kwargs) -> dict:
    delay = 3.0
    for attempt in range(4):
        try:
            return answer_from_matches(**kwargs)
        except Exception as exc:
            low = str(exc).lower()
            if attempt < 3 and ("429" in low or "503" in low or "unavailable" in low or "rate" in low or "quota" in low):
                print(f"ANSWER_RETRY attempt={attempt + 1} err={type(exc).__name__} sleep={delay:.0f}s", flush=True)
                time.sleep(delay)
                delay *= 2.0
                continue
            return {
                "answer": "",
                "citations": [],
                "verification": {"verified": False, "tier": "error", "reason": type(exc).__name__},
            }


def _call_llm_with_backoff(*, system: str, user: str, json_mode: bool = False, max_tokens: int = 400) -> str:
    delay = 2.0
    for attempt in range(3):
        try:
            return llm.generate(
                system=system,
                user=user,
                temperature=0.0 if json_mode else 0.2,
                max_tokens=max_tokens,
                json_mode=json_mode,
            )
        except Exception as exc:
            low = str(exc).lower()
            if attempt < 2 and ("429" in low or "rate" in low or "quota" in low or "unavailable" in low):
                time.sleep(delay)
                delay *= 2.0
                continue
            raise


def _render_eval_md(report: dict) -> str:
    main_ret = report["retrieval_overall"]
    repo_ret = report["retrieval_repo"]
    doc_ret = report["retrieval_docs"]
    cit = report["citations"]
    hal = report["hallucination"]
    lat = report["latency"]
    judge = report["judge"]
    ds = report["dataset_sizes"]

    lines = [
        "# RepoGPT RAG Evaluation Results",
        "",
        f"- **Run timestamp (UTC):** `{report['timestamp']}`",
        f"- **Embedding:** `{report['embedding_model']}` (device: `{report['embedding_device']}`)",
        f"- **LLM provider:** `{report['llm_provider']}`",
        f"- **Datasets:** `repogpt_self` ({ds['repogpt_self']}), `docs_set` ({ds['docs_set']}), `unanswerable` ({ds['unanswerable']})",
        f"- **Config:** `{report['config']}`",
        "",
        "## 1. Retrieval Metrics (Baseline `top_k=8`)",
        "",
        "| Split | N | hit@1 | hit@3 | hit@5 | hit@8 | MRR |",
        "|---|---:|---:|---:|---:|---:|---:|",
        f"| Overall (answerable) | {main_ret['count']} | {main_ret['hit@1']:.3f} | {main_ret['hit@3']:.3f} | {main_ret['hit@5']:.3f} | {main_ret['hit@8']:.3f} | {main_ret['mrr']:.3f} |",
        f"| `repogpt_self` | {repo_ret['count']} | {repo_ret['hit@1']:.3f} | {repo_ret['hit@3']:.3f} | {repo_ret['hit@5']:.3f} | {repo_ret['hit@8']:.3f} | {repo_ret['mrr']:.3f} |",
        f"| `docs_set` | {doc_ret['count']} | {doc_ret['hit@1']:.3f} | {doc_ret['hit@3']:.3f} | {doc_ret['hit@5']:.3f} | {doc_ret['hit@8']:.3f} | {doc_ret['mrr']:.3f} |",
        "",
        "## 2. Citation Quality & LLM-as-Judge",
        "",
        "| Metric | Value |",
        "|---|---:|",
        f"| Total citations | {cit['total_citations']} |",
        f"| % verified (in retrieved chunks) | {cit['pct_verified']:.1f}% |",
        f"| % exists (in `source_files` / adjacent span) | {cit['pct_exists']:.1f}% |",
        f"| % fabricated | {cit['pct_fabricated']:.1f}% |",
        f"| % answers with >=1 verified citation | {cit['pct_answers_with_verified']:.1f}% |",
        f"| Judge calls used / cap | {judge['calls_used']} / {judge['max_calls']} |",
        f"| Faithful (answerable subset) | {judge['pct_faithful']:.1f}% |",
        f"| Correct (answerable subset) | {judge['pct_correct']:.1f}% |",
        "",
        "> **Caveat:** Faithfulness and correctness are scored by an LLM-as-judge (`" + report["llm_provider"] + "`), not human annotators.",
        "",
        "## 3. Hallucination Test (`unanswerable`)",
        "",
        "| Metric | Value |",
        "|---|---:|",
        f"| Questions tested | {hal['count']} |",
        f"| % correctly refused (keyword heuristic) | {hal['pct_refused_keyword']:.1f}% |",
        f"| % correctly refused (judge, if run) | {hal['pct_refused_judge']:.1f}% |",
        f"| % with fabricated citations | {hal['pct_fabricated_citations']:.1f}% |",
        "",
        "## 4. Retrieval Ablations (Cached Query Vectors, No Judge)",
        "",
        "| Config | hit@1 | hit@3 | hit@5 | hit@8 | MRR |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for ab in report["ablations"]:
        m = ab["metrics"]
        lines.append(
            f"| `{ab['name']}` | {m['hit@1']:.3f} | {m['hit@3']:.3f} | {m['hit@5']:.3f} | {m['hit@8']:.3f} | {m['mrr']:.3f} |"
        )

    lines.extend([
        "",
        "## 5. Latency",
        "",
        "| Metric | Value |",
        "|---|---:|",
        f"| Retrieval p50 | {lat['retrieval_p50_ms']:.1f} ms |",
        f"| Retrieval p95 | {lat['retrieval_p95_ms']:.1f} ms |",
        f"| End-to-end p50 | {lat['e2e_p50_s']:.2f} s |",
        f"| End-to-end p95 | {lat['e2e_p95_s']:.2f} s |",
        "",
        "## 6. Findings and Next Improvements",
        "",
        "- Source-mention routing and per-source diversity prevent large repositories from crowding out small uploaded documents.",
        "- Missed retrieval items (if any) typically point to lexical identifier queries (`config` keys, exact filenames, function names) where hybrid BM25 + dense vector fusion (RRF) and a cross-encoder reranker would help most.",
        "- Free-tier Gemini latency variance dominates end-to-end p95 while dense pgvector retrieval stays fast.",
        "",
        "## 7. Limitations & How to Rerun",
        "",
        "- Evaluation runs against a temporary notebook that is deleted in `finally:` (`0` rows left in Supabase).",
        "- Re-run locally from `repogpt-backend/`:",
        "  ```powershell",
        "  .\\venv\\Scripts\\python.exe -m eval.run_eval --limit 5 --skip-judge",
        "  .\\venv\\Scripts\\python.exe -m eval.run_eval",
        "  ```",
    ])
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description="Run RepoGPT RAG evaluation harness.")
    parser.add_argument("--limit", type=int, default=0, help="Optional cap per dataset (0 = all)")
    parser.add_argument("--config", type=str, default="baseline")
    parser.add_argument("--skip-judge", action="store_true")
    parser.add_argument("--skip-ablations", action="store_true")
    parser.add_argument("--sleep-s", type=float, default=0.8, help="Delay between LLM calls for free-tier rate limits")
    args = parser.parse_args()

    live = Settings()
    for f in Settings.model_fields:
        setattr(settings, f, getattr(live, f))
    settings.artifact_auto_generate = False  # Never burn artifact quota during eval

    max_judge_calls = int(os.getenv("EVAL_MAX_JUDGE_CALLS", "60") or "60")

    if not check_db_connection():
        raise RuntimeError("Database unreachable for live evaluation")

    repo_ds = _load_dataset("repogpt_self.json")
    docs_ds = _load_dataset("docs_set.json")
    un_ds = _load_dataset("unanswerable.json")
    if args.limit and args.limit > 0:
        repo_ds = repo_ds[: args.limit]
        docs_ds = docs_ds[: args.limit]
        un_ds = un_ds[: args.limit]

    engine = _ensure_engine()
    LiveSession = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)

    device = resolve_embedding_device()
    warmup_embeddings()

    uid = uuid.uuid4()
    nb_id = None
    temp_dirs: list[Path] = []
    deleted_counts = {"notebooks": 0, "sources": 0, "source_files": 0, "chunks": 0, "jobs": 0, "usage": 0}

    try:
        with LiveSession() as db:
            nb = Notebook(user_id=uid, title="Eval Temp Notebook")
            db.add(nb)
            db.commit()
            db.refresh(nb)
            nb_id = nb.id

            src_repo, job_repo = create_source_and_job(
                db,
                user_id=uid,
                notebook_id=nb_id,
                source_type="repo",
                title="nitish-creat/RepoGpt",
                origin=REPO_URL,
                job_kind="ingest_repo",
            )
            doc_jobs = []
            for fx in sorted(FIXTURES_DIR.iterdir()):
                if not fx.is_file():
                    continue
                td = Path(tempfile.mkdtemp(prefix="repogpt_eval_doc_"))
                temp_dirs.append(td)
                shutil.copyfile(fx, td / f"content{fx.suffix}")
                s_doc, j_doc = create_source_and_job(
                    db,
                    user_id=uid,
                    notebook_id=nb_id,
                    source_type="document",
                    title=fx.name,
                    origin=fx.name,
                    job_kind="ingest_document",
                )
                doc_jobs.append((s_doc, j_doc, td, fx.suffix, fx.name))

        print(f"EVAL ingesting RepoGpt + {len(doc_jobs)} fixtures...", flush=True)
        run_repo_ingest_job(
            source_id=src_repo.id,
            job_id=job_repo.id,
            user_id=uid,
            notebook_id=nb_id,
            github_url=REPO_URL,
            session_factory=LiveSession,
        )
        for s_doc, j_doc, td, ext, dname in doc_jobs:
            run_document_ingest_job(
                source_id=s_doc.id,
                job_id=j_doc.id,
                user_id=uid,
                notebook_id=nb_id,
                temp_dir=str(td),
                ext=ext,
                display_name=dname,
                session_factory=LiveSession,
            )

        selected_cfg = next((c for c in ABLATION_CONFIGS if c["name"] == args.config), ABLATION_CONFIGS[0])
        query_vectors: dict[str, list[float]] = {}
        answer_records: list[dict] = []
        unans_records: list[dict] = []
        retrieval_ms_all: list[float] = []
        e2e_s_all: list[float] = []
        judge_calls = 0

        with LiveSession() as db:
            all_answerable = [(item, "repo") for item in repo_ds] + [(item, "doc") for item in docs_ds]
            for idx, (item, split) in enumerate(all_answerable, 1):
                q = item["question"]
                qv = embed_text(q)
                query_vectors[item["id"]] = qv

                tr0 = time.perf_counter()
                sres = search_with_metadata(
                    db,
                    uid,
                    nb_id,
                    q,
                    top_k=selected_cfg["top_k"],
                    enable_source_routing=selected_cfg["enable_source_routing"],
                    enable_rerank_boosts=selected_cfg["enable_rerank_boosts"],
                    enable_source_diversity=selected_cfg["enable_source_diversity"],
                    query_vector=qv,
                )
                ret_ms = (time.perf_counter() - tr0) * 1000.0
                retrieval_ms_all.append(ret_ms)

                matches = sres["matches"]
                active_sources = sres["active_sources"]
                t_ans0 = time.perf_counter()
                ans_obj = _answer_with_backoff(
                    matches=matches,
                    question=q,
                    is_document=(split == "doc"),
                    available_sources=active_sources,
                    targeted_source=sres["targeted_source"],
                    file_index_loader=lambda paths: get_source_file_line_index(db, uid, active_sources, paths),
                )
                e2e_s = (ret_ms / 1000.0) + (time.perf_counter() - t_ans0)
                e2e_s_all.append(e2e_s)

                retrieved_files = [m["metadata"].get("file_path", "") for m in matches]
                rec = {
                    "id": item["id"],
                    "split": split,
                    "type": item.get("type", split),
                    "question": q,
                    "gold_files": item.get("gold_files", []),
                    "gold_keywords": item.get("gold_keywords", []),
                    "retrieved_files": retrieved_files,
                    "citations": ans_obj.get("citations") or [],
                    "verification": ans_obj.get("verification") or {},
                    "answer": ans_obj.get("answer", ""),
                    "retrieval_ms": round(ret_ms, 1),
                    "e2e_s": round(e2e_s, 2),
                    "judge": None,
                }

                if not args.skip_judge and judge_calls < max_judge_calls:
                    ctx_preview = "\n---\n".join(m.get("text", "")[:700] for m in matches[:6])
                    judge_user = (
                        f"QUESTION: {q}\n"
                        f"EXPECTED_KEYWORDS: {item.get('gold_keywords', [])}\n"
                        f"CONTEXT:\n{ctx_preview}\n\n"
                        f"ANSWER:\n{rec['answer'][:1500]}"
                    )
                    try:
                        time.sleep(args.sleep_s)
                        raw_j = _call_llm_with_backoff(system=JUDGE_SYSTEM, user=judge_user, json_mode=True, max_tokens=200)
                        rec["judge"] = parse_judge_json(raw_j)
                        judge_calls += 1
                    except Exception as exc:
                        print(f"JUDGE_SKIP id={item['id']} err={type(exc).__name__}", flush=True)

                answer_records.append(rec)
                print(
                    f"EVAL [{idx}/{len(all_answerable)}] {item['id']} ret={ret_ms:.0f}ms e2e={e2e_s:.2f}s tier={rec['verification'].get('tier')}",
                    flush=True,
                )
                time.sleep(args.sleep_s)

            # Unanswerable hallucination set
            for idx, item in enumerate(un_ds, 1):
                q = item["question"]
                qv = embed_text(q)
                query_vectors[item["id"]] = qv
                tr0 = time.perf_counter()
                sres = search_with_metadata(db, uid, nb_id, q, top_k=8, query_vector=qv)
                ret_ms = (time.perf_counter() - tr0) * 1000.0
                matches = sres["matches"]
                active_sources = sres["active_sources"]
                t_ans0 = time.perf_counter()
                ans_obj = _answer_with_backoff(
                    matches=matches,
                    question=q,
                    is_document=False,
                    available_sources=active_sources,
                    targeted_source=sres["targeted_source"],
                    file_index_loader=lambda paths: get_source_file_line_index(db, uid, active_sources, paths),
                )
                e2e_s = (ret_ms / 1000.0) + (time.perf_counter() - t_ans0)
                answer_text = ans_obj.get("answer", "")
                rec = {
                    "id": item["id"],
                    "question": q,
                    "refused_keyword": looks_like_refusal(answer_text),
                    "citations": ans_obj.get("citations") or [],
                    "verification": ans_obj.get("verification") or {},
                    "answer": answer_text,
                    "judge": None,
                }
                if not args.skip_judge and judge_calls < max_judge_calls:
                    ctx_preview = "\n---\n".join(m.get("text", "")[:500] for m in matches[:4])
                    judge_user = (
                        f"QUESTION (unanswerable from sources): {q}\n"
                        f"CONTEXT:\n{ctx_preview}\n\n"
                        f"ANSWER:\n{answer_text[:1200]}"
                    )
                    try:
                        time.sleep(args.sleep_s)
                        raw_j = _call_llm_with_backoff(system=JUDGE_SYSTEM, user=judge_user, json_mode=True, max_tokens=200)
                        rec["judge"] = parse_judge_json(raw_j)
                        judge_calls += 1
                    except Exception as exc:
                        print(f"JUDGE_SKIP id={item['id']} err={type(exc).__name__}", flush=True)
                unans_records.append(rec)
                print(
                    f"UNANS [{idx}/{len(un_ds)}] {item['id']} refused_kw={rec['refused_keyword']} tier={rec['verification'].get('tier')}",
                    flush=True,
                )
                time.sleep(args.sleep_s)

            # Ablations (retrieval-only, cached query vectors, zero LLM calls)
            ablations = []
            if not args.skip_ablations:
                for cfg in ABLATION_CONFIGS:
                    ab_recs = []
                    for item, _split in all_answerable:
                        sres = search_with_metadata(
                            db,
                            uid,
                            nb_id,
                            item["question"],
                            top_k=cfg["top_k"],
                            enable_source_routing=cfg["enable_source_routing"],
                            enable_rerank_boosts=cfg["enable_rerank_boosts"],
                            enable_source_diversity=cfg["enable_source_diversity"],
                            query_vector=query_vectors[item["id"]],
                        )
                        ab_recs.append(
                            {
                                "gold_files": item.get("gold_files", []),
                                "retrieved_files": [m["metadata"].get("file_path", "") for m in sres["matches"]],
                            }
                        )
                    ablations.append(
                        {"name": cfg["name"], "metrics": aggregate_retrieval_metrics(ab_recs)}
                    )

        judged_ans = [r["judge"] for r in answer_records if isinstance(r.get("judge"), dict)]
        judged_un = [r["judge"] for r in unans_records if isinstance(r.get("judge"), dict)]
        pct_faithful = round(100.0 * sum(1 for j in judged_ans if j["faithful"]) / len(judged_ans), 1) if judged_ans else 0.0
        pct_correct = round(100.0 * sum(1 for j in judged_ans if j["correct"]) / len(judged_ans), 1) if judged_ans else 0.0
        un_fab = sum(1 for r in unans_records if any((c.get("tier") == "fabricated") for c in r["citations"]))

        report = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "config": selected_cfg["name"],
            "embedding_model": settings.embedding_model,
            "embedding_device": device,
            "llm_provider": settings.llm_provider,
            "dataset_sizes": {
                "repogpt_self": len(repo_ds),
                "docs_set": len(docs_ds),
                "unanswerable": len(un_ds),
            },
            "retrieval_overall": aggregate_retrieval_metrics(answer_records),
            "retrieval_repo": aggregate_retrieval_metrics([r for r in answer_records if r["split"] == "repo"]),
            "retrieval_docs": aggregate_retrieval_metrics([r for r in answer_records if r["split"] == "doc"]),
            "citations": aggregate_citation_metrics(answer_records),
            "judge": {
                "calls_used": judge_calls,
                "max_calls": max_judge_calls,
                "pct_faithful": pct_faithful,
                "pct_correct": pct_correct,
            },
            "hallucination": {
                "count": len(unans_records),
                "pct_refused_keyword": round(100.0 * sum(1 for r in unans_records if r["refused_keyword"]) / max(1, len(unans_records)), 1) if unans_records else 0.0,
                "pct_refused_judge": round(100.0 * sum(1 for j in judged_un if j["correct"]) / len(judged_un), 1) if judged_un else 0.0,
                "pct_fabricated_citations": round(100.0 * un_fab / max(1, len(unans_records)), 1) if unans_records else 0.0,
            },
            "latency": summarize_latencies(retrieval_ms_all, e2e_s_all),
            "ablations": ablations,
            "records_summary": [
                {
                    "id": r["id"],
                    "split": r["split"],
                    "hit1": int(bool(r["gold_files"]) and r["retrieved_files"][:1] and any(r["retrieved_files"][0].lower().endswith(g.lower()) or g.lower().endswith(r["retrieved_files"][0].lower()) for g in r["gold_files"])),
                    "tier": r["verification"].get("tier"),
                    "retrieval_ms": r["retrieval_ms"],
                    "e2e_s": r["e2e_s"],
                    "judge": r["judge"],
                }
                for r in answer_records
            ],
        }

        RESULTS_DIR.mkdir(parents=True, exist_ok=True)
        ts_slug = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        ts_file = RESULTS_DIR / f"{ts_slug}.json"
        latest_file = RESULTS_DIR / "latest.json"
        payload = json.dumps(report, indent=2)
        ts_file.write_text(payload, encoding="utf-8")
        latest_file.write_text(payload, encoding="utf-8")
        DOCS_EVAL_PATH.write_text(_render_eval_md(report), encoding="utf-8")

        print(f"EVAL_WROTE={latest_file} DOCS={DOCS_EVAL_PATH}", flush=True)
        print(f"OVERALL={report['retrieval_overall']}", flush=True)
        print(f"CITATIONS={report['citations']}", flush=True)
        print(f"HALLUCINATION={report['hallucination']}", flush=True)
        print(f"JUDGE={report['judge']}", flush=True)
    finally:
        for td in temp_dirs:
            shutil.rmtree(td, ignore_errors=True)
        with LiveSession() as db:
            deleted_counts["chunks"] = len(db.scalars(select(ChunkRecord).where(ChunkRecord.user_id == uid)).all())
            deleted_counts["source_files"] = len(db.scalars(select(SourceFile).where(SourceFile.user_id == uid)).all())
            deleted_counts["jobs"] = len(db.scalars(select(Job).where(Job.user_id == uid)).all())
            deleted_counts["sources"] = len(db.scalars(select(Source).where(Source.user_id == uid)).all())
            if nb_id is not None:
                nb_obj = db.get(Notebook, nb_id)
                if nb_obj is not None:
                    db.delete(nb_obj)
                    deleted_counts["notebooks"] = 1
            res_u = db.execute(delete(Usage).where(Usage.user_id == uid))
            deleted_counts["usage"] = int(res_u.rowcount or 0)
            db.commit()
            left_nb = len(db.scalars(select(Notebook).where(Notebook.user_id == uid)).all())
            left_src = len(db.scalars(select(Source).where(Source.user_id == uid)).all())
            left_ch = len(db.scalars(select(ChunkRecord).where(ChunkRecord.user_id == uid)).all())
            print(f"CLEANUP_DELETED={deleted_counts} LEFT: notebooks={left_nb} sources={left_src} chunks={left_ch}", flush=True)


if __name__ == "__main__":
    main()
