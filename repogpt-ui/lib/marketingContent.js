// Verified evaluation & system measurements for RepoGPT
// Single source of truth for numbers displayed on / and /login.

export const REAL_NUMBERS = {
  citationsVerified: {
    value: 99.5,
    exactPct: 99.49,
    formatted: "99.5%",
    totalChecked: 198,
    fabricatedPct: 0.0,
    source: "repogpt-backend/eval/results/latest.json",
  },
  retrievalHitAt1: {
    value: 80.0,
    ratio: 0.8,
    formatted: "80.0%",
    sampleSize: 35,
    source: "repogpt-backend/eval/results/latest.json",
  },
  retrievalHitAt3: {
    value: 88.6,
    ratio: 0.8857,
    formatted: "88.6%",
    sampleSize: 35,
    docsHitAt3Pct: 100.0,
    source: "repogpt-backend/eval/results/latest.json",
  },
  retrievalMrr: {
    value: 0.838,
    ratio: 0.8381,
    formatted: "0.838",
    sampleSize: 35,
    source: "repogpt-backend/eval/results/latest.json",
  },
  faithfulness: {
    value: 82.9,
    formatted: "82.9%",
    judgedCount: 43,
    source: "repogpt-backend/eval/results/latest.json",
  },
  correctness: {
    value: 80.0,
    formatted: "80.0%",
    judgedCount: 43,
    source: "repogpt-backend/eval/results/latest.json",
  },
  retrievalLatencyP50: {
    value: 0.77,
    ms: 773.82,
    formatted: "0.77 s",
    measuredLocally: true,
    source: "repogpt-backend/eval/results/latest.json",
  },
  e2eLatencyP50: {
    value: 4.6,
    formatted: "4.6 s",
    measuredLocally: true,
    source: "repogpt-backend/eval/results/latest.json",
  },
  e2eLatencyP95: {
    value: 12.8,
    exactSeconds: 12.83,
    formatted: "12.8 s",
    measuredLocally: true,
    source: "repogpt-backend/eval/results/latest.json",
  },
  sparseClone: {
    beforeMb: 970,
    afterMb: 7.8,
    durationSeconds: 4.8,
    formatted: "7.8 MB in 4.8 s",
    measuredLocally: true,
    source: "docs/reports/SparseClone_Report.md",
  },
  architectureAnalysis: {
    files: 138,
    modules: 19,
    links: 30,
    durationSeconds: 8,
    formatted: "19 modules, 30 links in 8 s",
    measuredLocally: true,
    source: "docs/reports/Day8_Report.md",
  },
  mindMapGeneration: {
    sources: 3,
    durationSeconds: 6.5,
    exactSeconds: 6.55,
    formatted: "3 sources in 6.5 s",
    measuredLocally: true,
    source: "docs/reports/Day7_Report.md",
  },
};

export const LINKS = {
  githubRepo: "https://github.com/nitish-creat/RepoGpt",
  githubIssues: "https://github.com/nitish-creat/RepoGpt/issues",
  evalReport: "https://github.com/nitish-creat/RepoGpt/blob/main/docs/EVAL.md",
  // TODO: confirm personal LinkedIn profile URL before public launch
  linkedin: null,
};

export const NAV_LINKS = [
  { label: "Features", href: "#story" },
  { label: "Results", href: "#measured" },
  { label: "GitHub", href: LINKS.githubRepo, external: true },
];

export const HERO_COPY = {
  eyebrow: "Source-grounded code & document notebook",
  headlineBefore: "Answers you can ",
  headlineAccent: "inspect",
  headlineAfter: ".",
  subline:
    "RepoGPT turns GitHub repos and documents into a notebook you can chat with. Every answer cites the exact file, line or page.",
  audience:
    "For developers, students and teams reading unfamiliar code and long documents.",
  primaryCta: "Get started",
  secondaryLink: "Watch the story",
  stats: [
    {
      value: REAL_NUMBERS.citationsVerified.formatted,
      label: "citations verified",
      caption: "measured on our eval set",
    },
    {
      value: REAL_NUMBERS.retrievalHitAt3.formatted,
      label: "right file in top 3",
      caption: "measured on our eval set",
    },
  ],
};

export const STORY_SCENES = [
  {
    id: "bring-everything",
    step: "01",
    headline: "Bring everything",
    benefit:
      "Type a repository URL and drop PDF or DOCX specs together. Every source indexes into one notebook.",
    statValue: REAL_NUMBERS.sparseClone.formatted,
    statLabel: `${REAL_NUMBERS.sparseClone.beforeMb} MB repo sparse-cloned selectively`,
    measuredLocally: REAL_NUMBERS.sparseClone.measuredLocally,
    highlightTarget: "nitish-creat/RepoGpt repo row",
  },
  {
    id: "ask",
    step: "02",
    headline: "Ask",
    benefit:
      "Ask across all enabled sources and follow streamed answers with inline file and page chips.",
    statValue: REAL_NUMBERS.retrievalHitAt3.formatted,
    statLabel: `right file in top 3 across ${REAL_NUMBERS.retrievalHitAt3.sampleSize} test questions`,
    measuredLocally: false,
    highlightTarget: "Primary citation chip",
  },
  {
    id: "verify",
    step: "03",
    headline: "Verify",
    benefit:
      "Click any citation chip to slide open the inspector drawer directly at the verified lines.",
    statValue: REAL_NUMBERS.citationsVerified.formatted,
    statLabel: `${REAL_NUMBERS.citationsVerified.totalChecked} citations verified, 0 fabricated`,
    measuredLocally: false,
    highlightTarget: "Verified lines 258-261",
  },
  {
    id: "mind-map",
    step: "04",
    headline: "See a document's shape",
    benefit:
      "Generate a hierarchical mind map across your sources and isolate any branch while sibling nodes dim.",
    statValue: `${REAL_NUMBERS.mindMapGeneration.durationSeconds} s`,
    statLabel: `Mind map across ${REAL_NUMBERS.mindMapGeneration.sources} notebook sources`,
    measuredLocally: REAL_NUMBERS.mindMapGeneration.measuredLocally,
    highlightTarget: "Retrieval & Grounding branch",
  },
  {
    id: "architecture",
    step: "05",
    headline: "See how a repo fits together",
    benefit:
      "Trace static imports by architectural layer and light up a single module's direct dependencies.",
    statValue: REAL_NUMBERS.architectureAnalysis.formatted,
    statLabel: `Parsed across ${REAL_NUMBERS.architectureAnalysis.files} repository files`,
    measuredLocally: REAL_NUMBERS.architectureAnalysis.measuredLocally,
    highlightTarget: "query_pipeline.py dependency path",
  },
];

export const MEASURED_HIGHLIGHTS = [
  {
    id: "verified",
    target: REAL_NUMBERS.citationsVerified.value,
    suffix: "%",
    decimals: 1,
    formatted: REAL_NUMBERS.citationsVerified.formatted,
    label: "Citations verified verbatim",
    meaning: `${REAL_NUMBERS.citationsVerified.totalChecked} emitted [source: ...] references checked; ${REAL_NUMBERS.citationsVerified.fabricatedPct.toFixed(1)}% fabricated.`,
    tag: "eval set · 198 citations",
  },
  {
    id: "hit3",
    target: REAL_NUMBERS.retrievalHitAt3.value,
    suffix: "%",
    decimals: 1,
    formatted: REAL_NUMBERS.retrievalHitAt3.formatted,
    label: "Right file in top 3 chunks",
    meaning: "Target file or document appeared inside the top 3 retrieved pgvector chunks.",
    tag: `eval set · n=${REAL_NUMBERS.retrievalHitAt3.sampleSize}`,
  },
  {
    id: "retrieval-p50",
    target: REAL_NUMBERS.retrievalLatencyP50.value,
    suffix: " s",
    decimals: 2,
    formatted: REAL_NUMBERS.retrievalLatencyP50.formatted,
    label: "Median retrieval latency",
    meaning: "pgvector cosine search, source routing, and per-source diversity caps combined.",
    tag: "measured locally",
  },
  {
    id: "e2e-p50",
    target: REAL_NUMBERS.e2eLatencyP50.value,
    suffix: " s",
    decimals: 1,
    formatted: REAL_NUMBERS.e2eLatencyP50.formatted,
    label: "Median end-to-end turn",
    meaning: `Full question-to-verified-citation response (p95 ${REAL_NUMBERS.e2eLatencyP95.formatted}).`,
    tag: "measured locally",
  },
];

export const EVAL_TABLE_ROWS = [
  {
    metric: "Citations verified",
    value: REAL_NUMBERS.citationsVerified.formatted,
    scope: `${REAL_NUMBERS.citationsVerified.totalChecked} checked · 0.0% fabricated`,
    meaning:
      "Emitted [source: ...] references matched verbatim inside retrieved pgvector chunks.",
    tag: "eval set",
  },
  {
    metric: "Retrieval hit@3",
    value: REAL_NUMBERS.retrievalHitAt3.formatted,
    scope: `n = ${REAL_NUMBERS.retrievalHitAt3.sampleSize} (100% on PDF docs)`,
    meaning:
      "Questions where the expected file or document landed in the top 3 chunks.",
    tag: `eval set n=${REAL_NUMBERS.retrievalHitAt3.sampleSize}`,
  },
  {
    metric: "Retrieval hit@1",
    value: REAL_NUMBERS.retrievalHitAt1.formatted,
    scope: `n = ${REAL_NUMBERS.retrievalHitAt1.sampleSize}`,
    meaning:
      "Questions where the very first ranked chunk came from the target file.",
    tag: `eval set n=${REAL_NUMBERS.retrievalHitAt1.sampleSize}`,
  },
  {
    metric: "Mean Reciprocal Rank (MRR)",
    value: REAL_NUMBERS.retrievalMrr.formatted,
    scope: `n = ${REAL_NUMBERS.retrievalMrr.sampleSize}`,
    meaning:
      "Average reciprocal rank of the first relevant chunk across test queries.",
    tag: `eval set n=${REAL_NUMBERS.retrievalMrr.sampleSize}`,
  },
  {
    metric: "Faithfulness (LLM-judged)",
    value: REAL_NUMBERS.faithfulness.formatted,
    scope: `${REAL_NUMBERS.faithfulness.judgedCount} judged (Gemini)`,
    meaning:
      "Answers whose claims stayed grounded in the retrieved source snippets.",
    tag: "eval set",
  },
  {
    metric: "Correctness (LLM-judged)",
    value: REAL_NUMBERS.correctness.formatted,
    scope: `${REAL_NUMBERS.correctness.judgedCount} judged (Gemini)`,
    meaning:
      "Answers judged factually complete against expected reference answers.",
    tag: "eval set",
  },
  {
    metric: "Retrieval latency p50",
    value: REAL_NUMBERS.retrievalLatencyP50.formatted,
    scope: "pgvector + source routing",
    meaning: "Median vector retrieval step before LLM generation.",
    tag: "measured locally",
  },
  {
    metric: "End-to-end latency p50 / p95",
    value: `${REAL_NUMBERS.e2eLatencyP50.formatted} / ${REAL_NUMBERS.e2eLatencyP95.formatted}`,
    scope: "Retrieval + cloud Gemini",
    meaning: "Full answer duration from prompt submission to verified response.",
    tag: "measured locally",
  },
];

export const FOUNDER_NOTE = {
  eyebrow: "Built by",
  headline: "Built by Nitish, B.Tech CSE student",
  paragraphs: [
    "Reading unfamiliar open-source repositories alongside multi-page specs meant constantly jumping between terminals, PDF tabs, and AI chats that guessed file names.",
    "RepoGPT started as an engineering project to keep code and documents inside one notebook where every claim stays pinned to a verifiable line or page.",
  ],
  tags: ["Open source", "FastAPI + Next.js", "PostgreSQL + pgvector"],
};

// Derived directly from `git log --merges --format='%ad %s' --date=short origin/main`
export const SHIPPED_TIMELINE = [
  {
    date: "2026-12-20",
    title: "DB foundation (SQLAlchemy, Alembic, pgvector) & Supabase JWT auth",
  },
  {
    date: "2026-12-20",
    title: "Supabase GitHub login, route protection & notebooks workspace",
  },
  {
    date: "2026-12-21",
    title: "pgvector retrieval, citation viewer drawer & 3-pane workspace UI",
  },
  {
    date: "2026-12-23",
    title: "Parallel ingest pool, tree-first sparse clone & 3-tier citation verification",
  },
  {
    date: "2026-12-25",
    title: "Auto overview, suggested questions, saved notes briefing & interactive mind map",
  },
  {
    date: "2026-12-25",
    title: "Deterministic repo architecture diagram, RAG eval suite & CI readiness",
  },
];

export const PRIVACY_NOTICE = {
  headline: "Privacy and the Gemini free tier",
  body: "Prompts and retrieved snippets sent on the Google Gemini free tier may be used by Google to improve its products under Google's API terms. Do not upload confidential code, credentials, or private documents — use public GitHub repos or self-host with Ollama.",
};

export const FAQ_ITEMS = [
  {
    id: "faq-sources",
    question: "What sources and limits apply inside each notebook?",
    answer:
      "You can combine up to 15 sources per notebook: public https://github.com repositories and uploaded PDF, DOCX, TXT, or Markdown files up to 10 MB each.",
  },
  {
    id: "faq-quotas",
    question: "What daily workspace quotas are enforced?",
    answer:
      "Each account allows up to 10 notebooks, 60 total sources, and 30,000 indexed chunks, alongside daily quotas of 50 chat queries, 20 generated artifacts, and 20 AI requests per minute.",
  },
  {
    id: "faq-cold-start",
    question: "Why does the very first load sometimes take ~30 to 60 seconds?",
    answer:
      "The backend API runs on free CPU hosting that sleeps after inactivity. During wake-up, the workspace polls /health and opens once ready.",
  },
  {
    id: "faq-citations",
    question: "How are citations checked on the server?",
    answer:
      "Every [source: ...] bracket returned by the LLM is parsed and checked against retrieved pgvector chunks and stored source_files rows, separating verified matches from repo-present or unverified references.",
  },
  {
    id: "faq-delete",
    question: "How do I delete my notebooks and indexed data?",
    answer:
      "You can remove individual sources or notebooks inside the workspace, or erase all notebooks, files, chunks, chats, notes, artifacts, and usage records from Account & Data Rights inside /app.",
  },
];
