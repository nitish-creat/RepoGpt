"""
Optional synthetic dataset builder for RepoGPT evaluation.

Samples up to `max_chunks` random chunks from a ready repo source in the DB,
asks the configured LLM to produce one question answerable only from that chunk,
and writes deterministic output to `eval/datasets/synthetic.json`.
"""

import argparse
import json
import os
from pathlib import Path
import random
import sys
import time

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.chdir(str(ROOT))

from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings, settings
from app.db.models import ChunkRecord, Source
from app.db.session import _ensure_engine
from app.services import llm


def main():
    parser = argparse.ArgumentParser(description="Generate synthetic eval questions from repo chunks.")
    parser.add_argument("--max-chunks", type=int, default=30)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--out", type=str, default="eval/datasets/synthetic.json")
    args = parser.parse_args()

    live = Settings()
    for f in Settings.model_fields:
        setattr(settings, f, getattr(live, f))

    cap = max(1, min(30, args.max_chunks))
    engine = _ensure_engine()
    Session = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    with Session() as db:
        src = db.scalar(
            select(Source)
            .where(Source.type == "repo", Source.status == "ready")
            .order_by(Source.updated_at.desc())
            .limit(1)
        )
        if src is None:
            print("No ready repo source found.")
            return
        chunks = list(
            db.scalars(
                select(ChunkRecord).where(ChunkRecord.source_id == src.id)
            ).all()
        )

    rng = random.Random(args.seed)
    sampled = rng.sample(chunks, min(cap, len(chunks)))
    items = []
    for idx, ch in enumerate(sampled, 1):
        prompt = (
            "Write ONE concise technical question answerable ONLY from this snippet. "
            "Output ONLY the question sentence, no preamble.\n\n"
            f"File: {ch.file_path}\n{ch.text[:1200]}"
        )
        q = llm.generate(
            system="You create evaluation questions strictly grounded in code snippets.",
            user=prompt,
            temperature=0.2,
            max_tokens=120,
        ).strip()
        if q:
            items.append(
                {
                    "id": f"syn-{idx:02d}",
                    "question": q,
                    "type": "synthetic",
                    "gold_files": [ch.file_path],
                    "gold_keywords": [],
                }
            )
        time.sleep(0.4)

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(items, indent=2), encoding="utf-8")
    print(f"Wrote {len(items)} synthetic questions to {out_path}")


if __name__ == "__main__":
    main()
