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
  { label: "Features", href: "#chapters" },
  { label: "Results", href: "#results" },
  { label: "GitHub", href: LINKS.githubRepo, external: true },
];

export const HERO_COPY = {
  headlineBefore: "Ask your code and documents anything. Get answers you can ",
  headlineAccent: "verify",
  headlineAfter: ".",
  subline:
    "RepoGPT turns GitHub repos and documents into a notebook you can chat with. Every answer cites the exact file, line or page.",
  audience:
    "Built for developers, students and teams reading unfamiliar code and long documents.",
  primaryCta: "Get started",
  secondaryLink: "See how it works",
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

export const STORY_CHAPTERS = [
  {
    id: "bring-everything",
    eyebrow: "01 · Multi-source notebooks",
    headline: "Bring repos and documents together",
    benefit: "Repos and documents in one notebook. Ask across all of them.",
    statValue: REAL_NUMBERS.sparseClone.formatted,
    statLabel: `${REAL_NUMBERS.sparseClone.beforeMb} MB repo cloned as ${REAL_NUMBERS.sparseClone.afterMb} MB`,
    statCaption: "Tree-first sparse clone skips binaries and lockfiles",
    measuredLocally: REAL_NUMBERS.sparseClone.measuredLocally,
  },
  {
    id: "ask-verify",
    eyebrow: "02 · Grounded answers",
    headline: "Ask, then inspect the line",
    benefit: "Every answer points to the exact file and line, or page.",
    statValue: REAL_NUMBERS.retrievalHitAt3.formatted,
    statLabel: `right file in top 3 (${REAL_NUMBERS.retrievalHitAt3.sampleSize} questions)`,
    statCaption: "Server checks every citation against retrieved chunks",
    measuredLocally: false,
  },
  {
    id: "mind-map",
    eyebrow: "03 · Mind maps",
    headline: "See a document's shape",
    benefit: "Understand a long document before you read it.",
    statValue: REAL_NUMBERS.mindMapGeneration.formatted,
    statLabel: `Mind map of a ${REAL_NUMBERS.mindMapGeneration.sources}-source notebook`,
    statCaption: "Click any node to read its summary or highlight its source",
    measuredLocally: REAL_NUMBERS.mindMapGeneration.measuredLocally,
  },
  {
    id: "architecture",
    eyebrow: "04 · Architecture diagram",
    headline: "See how a repo fits together",
    benefit: "Know where to start in an unfamiliar codebase.",
    statValue: REAL_NUMBERS.architectureAnalysis.formatted,
    statLabel: `${REAL_NUMBERS.architectureAnalysis.files} files parsed from real imports`,
    statCaption: "Edges come from AST and static imports, not LLM guesses",
    measuredLocally: REAL_NUMBERS.architectureAnalysis.measuredLocally,
  },
  {
    id: "never-blank",
    eyebrow: "05 · Guided exploration",
    headline: "Never face a blank chat",
    benefit: "Start with the right questions. Keep what you learn.",
    statValue: REAL_NUMBERS.e2eLatencyP50.formatted,
    statLabel: `median answer (p95 ${REAL_NUMBERS.e2eLatencyP95.formatted})`,
    statCaption: "Suggested prompts and saved briefings in one workspace",
    measuredLocally: REAL_NUMBERS.e2eLatencyP50.measuredLocally,
  },
];

export const EVAL_TABLE_ROWS = [
  {
    metric: "Citations verified",
    value: REAL_NUMBERS.citationsVerified.formatted,
    scope: `${REAL_NUMBERS.citationsVerified.totalChecked} checked, ${REAL_NUMBERS.citationsVerified.fabricatedPct.toFixed(1)}% fabricated`,
    meaning:
      "Share of emitted [source: ...] references found verbatim inside retrieved pgvector chunks.",
    measuredLocally: false,
  },
  {
    metric: "Retrieval hit@3",
    value: REAL_NUMBERS.retrievalHitAt3.formatted,
    scope: `n = ${REAL_NUMBERS.retrievalHitAt3.sampleSize} (100% on PDF docs)`,
    meaning:
      "Questions where the expected file or document appeared in the top 3 retrieved chunks.",
    measuredLocally: false,
  },
  {
    metric: "Retrieval hit@1",
    value: REAL_NUMBERS.retrievalHitAt1.formatted,
    scope: `n = ${REAL_NUMBERS.retrievalHitAt1.sampleSize}`,
    meaning:
      "Questions where the very first ranked chunk came from the target file.",
    measuredLocally: false,
  },
  {
    metric: "Mean Reciprocal Rank (MRR)",
    value: REAL_NUMBERS.retrievalMrr.formatted,
    scope: `n = ${REAL_NUMBERS.retrievalMrr.sampleSize}`,
    meaning:
      "Average reciprocal rank of the first matching chunk (1.0 means always ranked #1).",
    measuredLocally: false,
  },
  {
    metric: "Faithfulness (LLM-judged)",
    value: REAL_NUMBERS.faithfulness.formatted,
    scope: `${REAL_NUMBERS.faithfulness.judgedCount} judged (Gemini)`,
    meaning:
      "Answers containing only claims directly supported by retrieved context snippets.",
    measuredLocally: false,
  },
  {
    metric: "Correctness (LLM-judged)",
    value: REAL_NUMBERS.correctness.formatted,
    scope: `${REAL_NUMBERS.correctness.judgedCount} judged (Gemini)`,
    meaning:
      "Answers rated factually complete against expected reference answers.",
    measuredLocally: false,
  },
  {
    metric: "Retrieval latency p50",
    value: REAL_NUMBERS.retrievalLatencyP50.formatted,
    scope: "pgvector + heuristics",
    meaning: "Median vector query and source-routing runtime.",
    measuredLocally: REAL_NUMBERS.retrievalLatencyP50.measuredLocally,
  },
  {
    metric: "End-to-end latency p50 / p95",
    value: `${REAL_NUMBERS.e2eLatencyP50.formatted} / ${REAL_NUMBERS.e2eLatencyP95.formatted}`,
    scope: "Retrieval + cloud Gemini",
    meaning: "Full turn duration from question submit to verified response.",
    measuredLocally: REAL_NUMBERS.e2eLatencyP50.measuredLocally,
  },
];

export const FOUNDER_NOTE = {
  eyebrow: "Built by",
  headline: "Built by Nitish, B.Tech CSE student",
  paragraphs: [
    "Reading unfamiliar open-source repositories alongside multi-page specs meant constantly jumping between terminals, PDF tabs, and AI chats that made up file names.",
    "RepoGPT started as an engineering project to keep both code and documents inside one notebook where every claim stays pinned to a real line number or page.",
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
  headline: "A straight note on privacy and the Gemini free tier",
  body: "Do not upload confidential, proprietary, or sensitive code and secrets. Prompts and retrieved snippets sent via the Google Gemini free tier may be used by Google to improve its products according to Google's API terms. Use public GitHub repos and non-confidential documents, or run Ollama locally when self-hosting.",
};

export const FAQ_ITEMS = [
  {
    id: "faq-sources",
    question: "What sources and file formats can I add to a notebook?",
    answer:
      "You can combine up to 15 sources per notebook: public https://github.com repositories and uploaded PDF, DOCX, TXT, or Markdown files up to 10 MB each.",
  },
  {
    id: "faq-quotas",
    question: "What are the workspace and rate limits?",
    answer:
      "Accounts support up to 10 notebooks, 15 sources per notebook (60 total sources and 30,000 indexed chunks), plus free-tier quotas of 50 queries/day, 20 generated artifacts/day, and 20 AI requests/minute.",
  },
  {
    id: "faq-cold-start",
    question: "Why does the very first load sometimes take ~30 to 60 seconds?",
    answer:
      "The backend API runs on a free CPU Hugging Face Space that sleeps after inactivity. When it wakes up, the workspace automatically polls /health and refreshes once ready.",
  },
  {
    id: "faq-hallucinations",
    question: "How does RepoGPT check citations?",
    answer:
      "Every citation tag emitted by the model is checked on the server against retrieved pgvector chunks and stored source files, separating verified matches from repo-present or unverified references.",
  },
  {
    id: "faq-delete",
    question: "How do I delete my notebooks and indexed data?",
    answer:
      "You can remove individual sources or notebooks inside the workspace, or wipe all stored notebooks, files, chunks, chats, notes, artifacts, and usage records from Account & Data Rights inside /app.",
  },
];
