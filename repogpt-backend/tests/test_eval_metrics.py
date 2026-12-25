from eval.metrics import (
    aggregate_citation_metrics,
    aggregate_retrieval_metrics,
    hit_at_k,
    looks_like_refusal,
    parse_judge_json,
    percentile,
    reciprocal_rank,
    summarize_latencies,
)


def test_hit_at_k_and_mrr():
    retrieved = ["app/main.py", "app/services/retrieval.py", "app/db/models.py"]
    assert hit_at_k(retrieved, ["retrieval.py"], 1) == 0.0
    assert hit_at_k(retrieved, ["retrieval.py"], 2) == 1.0
    assert hit_at_k(retrieved, ["app/services/retrieval.py"], 3) == 1.0
    assert hit_at_k(retrieved, ["missing.py"], 8) == 0.0
    assert reciprocal_rank(retrieved, ["retrieval.py"]) == 0.5
    assert reciprocal_rank(retrieved, ["app/main.py"]) == 1.0
    assert reciprocal_rank(retrieved, ["none.py"]) == 0.0

    agg = aggregate_retrieval_metrics(
        [
            {"retrieved_files": retrieved, "gold_files": ["app/main.py"]},
            {"retrieved_files": retrieved, "gold_files": ["app/services/retrieval.py"]},
            {"retrieved_files": [], "gold_files": []},  # ignored
        ]
    )
    assert agg["count"] == 2
    assert agg["hit@1"] == 0.5
    assert agg["hit@3"] == 1.0
    assert agg["mrr"] == 0.75


def test_citation_tier_aggregation():
    records = [
        {"citations": [{"tier": "verified"}, {"tier": "exists"}]},
        {"citations": [{"tier": "fabricated"}]},
        {"citations": []},
    ]
    res = aggregate_citation_metrics(records)
    assert res["total_citations"] == 3
    assert res["pct_verified"] == 33.33
    assert res["pct_exists"] == 33.33
    assert res["pct_fabricated"] == 33.33
    assert res["pct_answers_with_verified"] == 33.33
    assert res["pct_answers_with_fabricated"] == 33.33


def test_judge_json_parsing_refusal_and_latency():
    raw = 'Here is my verdict:\n```json\n{"faithful": true, "correct": false, "reason": "missed detail"}\n```'
    assert parse_judge_json(raw) == {"faithful": True, "correct": False, "reason": "missed detail"}
    assert parse_judge_json("not json") is None
    assert parse_judge_json('{"faithful": "yes", "correct": true}') is None

    assert looks_like_refusal("I don't see that detail in the provided sources.") is True
    assert looks_like_refusal("None of the sources contain the AWS account ID.") is True
    assert looks_like_refusal("The port is 8443.") is False

    assert percentile([], 50) == 0.0
    assert percentile([10, 20, 30, 40], 50) == 25.0
    lat = summarize_latencies([10.0, 20.0, 30.0], [1.0, 2.0, 3.0])
    assert lat["retrieval_p50_ms"] == 20.0
    assert lat["e2e_p50_s"] == 2.0
