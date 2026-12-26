// Real source code excerpts from this repository.
// Unit test `test/landing.test.js` verifies every line against the files on disk
// so `path:line` tags shown in the hero spotlight and /login scene stay accurate.

export const HERO_INSPECT_SNIPPETS = [
  {
    path: "repogpt-backend/app/main.py",
    displayPath: "app/main.py",
    startLine: 22,
    lines: [
      "@asynccontextmanager",
      "async def lifespan(app: FastAPI):",
      "    # Perform startup validation (logs warnings for missing keys/DB without crashing)",
      "    validate_llm_startup()",
      "    validate_db_startup()",
      "    # Mark jobs orphaned by a previous server process as failed cleanly",
      "    if settings.is_database_configured and not os.environ.get(\"PYTEST_CURRENT_TEST\"):",
      "        sweep_interrupted_jobs()",
      "    # Warm up local embeddings in the background when running the live server",
      "    if not os.environ.get(\"PYTEST_CURRENT_TEST\"):",
      "        threading.Thread(target=warmup_embeddings, daemon=True).start()",
      "    yield",
    ],
  },
  {
    path: "repogpt-backend/app/services/retrieval.py",
    displayPath: "app/services/retrieval.py",
    startLine: 199,
    lines: [
      "    if scored:",
      "        scored.sort(key=lambda item: item[0], reverse=True)",
      "        top_score, top_src = scored[0]",
      "        second_score = scored[1][0] if len(scored) > 1 else 0.0",
      "        # Clearly unique winner",
      "        if top_score >= 0.82 and (top_score - second_score) >= 0.12:",
      "            return top_src, \"high\"",
      "        if top_score >= 0.68 and (top_score - second_score) >= 0.10:",
      "            # Partial distinctive token like \"invoice\" matching only one document",
      "            if top_src.type == \"document\":",
      "                return top_src, \"high\"",
      "            return top_src, \"medium\"",
      "        if top_score >= 0.68 and second_score < 0.68:",
      "            return top_src, \"medium\"",
    ],
  },
  {
    path: "repogpt-backend/app/services/query_pipeline.py",
    displayPath: "app/services/query_pipeline.py",
    startLine: 258,
    lines: [
      "    raw_cited = _extract_raw_citations(answer)",
      "    if not raw_cited:",
      "        return [], {",
      "            \"verified\": False,",
      "            \"tier\": \"none\",",
      "            \"reason\": \"no_citations\",",
      "            \"detail\": \"Answer contained no [source: ...] citations to check.\",",
      "            \"counts\": {\"verified\": 0, \"exists\": 0, \"fabricated\": 0},",
      "        }",
      "",
      "    citations: list[dict] = []",
      "    exists_list: list[str] = []",
      "    fabricated_list: list[str] = []",
    ],
  },
];

export const FLAT_HERO_INSPECT_LINES = HERO_INSPECT_SNIPPETS.flatMap((snippet) =>
  snippet.lines.map((text, idx) => ({
    id: `${snippet.displayPath}:${snippet.startLine + idx}`,
    path: snippet.path,
    displayPath: snippet.displayPath,
    lineNumber: snippet.startLine + idx,
    text,
  }))
);

// Calm excerpt reused on /login left panel
export const LOGIN_INSPECT_SNIPPET = {
  path: "repogpt-backend/app/services/query_pipeline.py",
  displayPath: "app/services/query_pipeline.py",
  startLine: 258,
  defaultFocusLine: 258,
  lines: HERO_INSPECT_SNIPPETS[2].lines.slice(0, 9),
};
