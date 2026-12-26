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

export const HERO_CONTENT = {
  badge: "New: Cited Q&A, Mind Maps & Architecture Diagrams",
  headlinePrefix: "Talk to your ",
  headlineGradient: "codebase.",
  subtitle:
    "Combine public GitHub repositories and PDF/DOCX/TXT/MD documents inside one notebook. Get grounded answers with clickable file, line, and page citations.",
  guarantees: [
    "Public GitHub repos + PDF/DOCX/TXT/MD",
    "Server-verified line & page citations",
    "Open-source FastAPI + Next.js + pgvector stack",
  ],
};

export const LOGO_MARQUEE = [
  "PostgreSQL + pgvector",
  "Python AST Parser",
  "Sentence-Transformers",
  "Supabase Auth",
  "Google Gemini + Ollama",
  "FastAPI",
  "Next.js",
  "React Flow",
];

export const STATS = [
  {
    target: REAL_NUMBERS.retrievalHitAt3.value,
    prefix: "",
    suffix: "%",
    display: REAL_NUMBERS.retrievalHitAt3.formatted,
    label: "Retrieval Hit@3",
    description:
      "Target source found in top-3 chunks across 35 answerable queries (100% on PDF docs), measured on our eval set.",
    color: "text-secondary",
  },
  {
    target: REAL_NUMBERS.citationsVerified.value,
    prefix: "",
    suffix: "%",
    display: REAL_NUMBERS.citationsVerified.formatted,
    label: "Verified Citations",
    description:
      "Citations matched strictly to retrieved chunks across 198 emitted citations (0.0% fabricated on answerable set), measured on our eval set.",
    color: "text-primary",
  },
  {
    target: REAL_NUMBERS.faithfulness.value,
    prefix: "",
    suffix: "%",
    display: REAL_NUMBERS.faithfulness.formatted,
    label: "Faithful Answers",
    description:
      "LLM-as-judge faithfulness score on the answerable eval split with 0.77 s median retrieval latency, measured on our eval set.",
    color: "text-tertiary",
  },
];

export const FEATURES = [
  {
    id: "citations",
    title: "Server-Verified Citations",
    description:
      "Every citation tag is checked server-side against retrieved pgvector chunks and stored source_files, classifying each link as verified, found in repo, or unverified.",
    badge: "3-tier provenance check",
    accent: "secondary",
  },
  {
    id: "ast",
    title: "Python AST & Import Graphs",
    description:
      "Builds deterministic directory and import dependency graphs across Python, JS/TS, Java, and C/C++ before asking the LLM only for high-level module summaries.",
    badge: "Deterministic graph first",
    accent: "primary",
  },
  {
    id: "specs",
    title: "Multi-Source Notebooks",
    description:
      "Group up to 15 GitHub repos and technical documents per notebook, toggle individual sources on/off, and route filename questions cleanly.",
    badge: "Up to 15 sources / notebook",
    accent: "tertiary",
  },
  {
    id: "documents",
    title: "Document Analyzer",
    description:
      "Upload PDF, DOCX, TXT, or Markdown specs up to 10 MB with magic-byte validation and page-pinned citations alongside repository code.",
    badge: "PDF • DOCX • TXT • MD",
    accent: "secondary",
  },
  {
    id: "explorer",
    title: "Studio Artifacts & Viewer",
    description:
      "Generate workspace overviews, suggested questions, interactive mind maps, architecture diagrams, and saved notes, with one-click file and line inspection.",
    badge: "Mind map • Architecture • Notes",
    accent: "primary",
  },
  {
    id: "privacy",
    title: "Hybrid AI & Clear Data Controls",
    description:
      "Runs Gemini or Groq in the cloud (or local Ollama in self-hosted setups) over 768-dim all-mpnet-base-v2 vectors, with one-click Delete My Data.",
    badge: "Gemini · Groq · Ollama",
    accent: "tertiary",
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: 1,
    title: "Add Repos & Docs",
    description:
      "Create a notebook and combine public GitHub repositories alongside PDF, DOCX, TXT, or Markdown specs.",
    badge: "https://github.com/nitish-creat/RepoGpt",
    color: "text-secondary",
    bgColor: "bg-secondary/20",
  },
  {
    step: 2,
    title: "Sparse Clone & Vector Index",
    description:
      "RepoGPT fetches trees first to skip binaries/lockfiles, extracts AST symbols & doc pages, and indexes 768-dim vectors in PostgreSQL/pgvector.",
    badge: "Indexing sources: 100% Complete",
    color: "text-primary",
    bgColor: "bg-primary/20",
  },
  {
    step: 3,
    title: "Ask, Verify & Visualize",
    description:
      "Toggle active sources, inspect cited lines or pages in the drawer, explore Studio mind maps and architecture diagrams, and save notes.",
    badge: "Citation verified in chunk ✓",
    color: "text-tertiary",
    bgColor: "bg-tertiary/20",
  },
];

export const HIGHLIGHTS = [
  {
    id: "eval-provenance",
    eyebrow: "Measured on our eval set",
    metric: "88.6% Hit@3 · 99.5% Verified",
    description:
      "Evaluated across 35 answerable code/document questions and 8 unanswerable refusal tests using all-mpnet-base-v2 + Gemini, hitting 100% Hit@3 on documents and 0% fabricated citations on answerable queries.",
    footerLabel: "See docs/EVAL.md",
    accentClass: "text-[#5de6ff] bg-[#5de6ff]/10 border-[#5de6ff]/25",
  },
  {
    id: "deterministic-diagrams",
    eyebrow: "Studio Workspace",
    metric: "Interactive Mind Map & Graph",
    description:
      "Explore codebase structure without hand-drawn diagrams: edges come deterministically from directory trees and static imports while clicking any node opens its indexed source files.",
    footerLabel: "React Flow + Dagre",
    accentClass: "text-primary bg-primary/10 border-primary/25",
  },
  {
    id: "honest-guardrails",
    eyebrow: "Free-Tier Transparency",
    metric: "Per-User Quotas & Data Wipe",
    description:
      "Every notebook is scoped per authenticated user with rate limits, upload validation, and one-click Delete My Data. Designed strictly for public repos and non-confidential docs.",
    footerLabel: "See /privacy & /terms",
    accentClass: "text-emerald-300 bg-emerald-500/10 border-emerald-500/25",
  },
];

export const FAQ_ITEMS = [
  {
    id: "faq-1",
    question: "Is RepoGPT free to use?",
    answer:
      "Yes. You can sign in with GitHub and create up to 10 notebooks combining public GitHub repositories and PDF, DOCX, TXT, or Markdown specs within daily free-tier limits.",
  },
  {
    id: "faq-2",
    question: "Which sources and formats are supported?",
    answer:
      "Notebooks support public https://github.com repositories (sparse tree-first clone + Python AST and multi-language text chunking) alongside PDF, DOCX, TXT, and Markdown documents up to 10 MB.",
  },
  {
    id: "faq-3",
    question: "Should I upload confidential or proprietary code?",
    answer:
      "No. When running against the public Google Gemini free tier, prompts and retrieved context snippets are sent to Google APIs and may be used by Google to improve its products. Only index public repos and non-sensitive documents (or self-host locally with Ollama).",
  },
  {
    id: "faq-4",
    question: "How does RepoGPT reduce hallucinations?",
    answer:
      "Retrieval uses 768-dim all-mpnet-base-v2 vectors in pgvector plus filename/code-vs-doc re-ranking, and every [source: ...] tag returned by the LLM is checked server-side against retrieved chunks and stored source_files.",
  },
  {
    id: "faq-5",
    question: "How can I delete my notebooks and indexed data?",
    answer:
      "You can delete individual sources or notebooks inside the workspace, or wipe all of your stored notebooks, sources, chunks, chats, notes, and artifacts at once via Delete My Data in your account menu.",
  },
];

export const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "FAQ", href: "#faq" },
];
