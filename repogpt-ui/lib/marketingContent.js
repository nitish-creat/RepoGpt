// SAMPLE CONTENT — replace with real data before public launch

export const HERO_CONTENT = {
  badge: "✦ New: Chat with any codebase — now with Document Analyzer",
  headlinePrefix: "Talk to your ",
  headlineGradient: "codebase.",
  subtitle:
    "Paste a GitHub repository or drop an RFC spec. Receive deterministic answers grounded directly in AST source syntax with interactive file and line citations.",
  guarantees: [
    "No credit card required",
    "Instant sync on public repos",
    "SOC-2 Type II controls",
  ],
};

export const LOGO_MARQUEE = [
  "Stanford AI",
  "Caltech CS",
  "Linear Labs",
  "Vercel Eng",
  "Supabase Cloud",
  "Cloudflare Dev",
  "Prisma ORM",
  "MIT CSAIL",
];

export const STATS = [
  {
    target: 14200,
    prefix: "",
    suffix: "+",
    display: "14.2k",
    label: "Active Knowledge Base",
    description: "Repositories indexed and continuously synchronized",
    color: "text-secondary",
  },
  {
    target: 3800000,
    prefix: "",
    suffix: "+",
    display: "3.8M",
    label: "AST Depth",
    description: "Lines of code parsed into unified dependency graphs",
    color: "text-primary",
  },
  {
    target: 98.7,
    prefix: "",
    suffix: "%",
    display: "98.7%",
    label: "Determinism Score",
    description: "Answers directly cited with file coordinates & lines",
    color: "text-tertiary",
  },
];

export const FEATURES = [
  {
    id: "citations",
    title: "Deterministic Citations",
    description:
      "Zero speculative assertions. Every answer is coupled to explicit line ranges, symbol definitions, and AST paths that you can inspect in one click.",
    badge: "Target: src/kernel/sched.c#L402",
    accent: "secondary",
  },
  {
    id: "ast",
    title: "Full-Repository Semantic AST",
    description:
      "Goes beyond surface README scanning. RepoGPT tokenizes cross-file dependencies, abstract syntax trees, and polymorphic call sites in memory.",
    badge: "Rust • TypeScript • Go • Python • C++",
    accent: "primary",
  },
  {
    id: "specs",
    title: "Spec & RFC Co-Analysis",
    description:
      "Drop architecture RFCs, API swagger manifests, or system design docs side-by-side with your code to spot architectural drift and contract violations.",
    badge: "Draft RFC vs Code: Synced",
    accent: "tertiary",
  },
  {
    id: "documents",
    title: "Document Analyzer",
    description:
      "Upload PDFs, DOCX, TXT, or Markdown specs and query them conversationally with page-pinned citations and hybrid AI analysis.",
    badge: "PDF • DOCX • TXT • MD",
    accent: "secondary",
  },
  {
    id: "explorer",
    title: "Cited Source Viewer",
    description:
      "Click any citation chip to inspect matching repository lines or extracted document pages directly inside your notebook workspace.",
    badge: "Line & page viewer",
    accent: "primary",
  },
  {
    id: "privacy",
    title: "Zero-Persistence Privacy",
    description:
      "Your proprietary IP stays strictly yours. Zero telemetry retention, isolated encrypted index partitions, and strict enterprise security controls.",
    badge: "Air-gapped VPC Ready",
    accent: "tertiary",
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: 1,
    title: "Add Repos & Docs",
    description:
      "Create a notebook and combine public GitHub repositories alongside PDF, DOCX, TXT, or Markdown specs.",
    badge: "https://github.com/vllm-project/vllm",
    color: "text-secondary",
    bgColor: "bg-secondary/20",
  },
  {
    step: 2,
    title: "Semantic & AST Indexing",
    description:
      "RepoGPT parses AST code symbols, extracts document pages, and indexes 768-dim vectors in PostgreSQL/pgvector.",
    badge: "Indexing sources: 100% Complete",
    color: "text-primary",
    bgColor: "bg-primary/20",
  },
  {
    step: 3,
    title: "Ask, Cite & Save Notes",
    description:
      "Toggle active sources, chat across your notebook with verified file/page citations, and save insights as notes.",
    badge: "Direct citation pinned ✓",
    color: "text-tertiary",
    bgColor: "bg-tertiary/20",
  },
];

export const TESTIMONIALS = [
  {
    id: 1,
    rating: 5,
    quote:
      "Onboarded to a 600,000-line C++ physics engine in three days. The ability to click directly from the explanation to the exact line in source code eliminates AI hallucinations entirely.",
    author: "Marcus Vance",
    role: "Staff Infrastructure Engineer",
    company: "Monolith Systems",
    avatarInitials: "MV",
    avatarBg: "from-indigo-500 to-purple-600",
  },
  {
    id: 2,
    rating: 5,
    quote:
      "Uploading our architecture PDFs alongside the backend repository let new engineers trace every API contract back to exact source lines in minutes instead of days.",
    author: "Dr. Elena Rostova",
    role: "CS Faculty & Lab Lead",
    company: "MIT CSAIL",
    avatarInitials: "ER",
    avatarBg: "from-purple-600 to-pink-500",
  },
  {
    id: 3,
    rating: 5,
    quote:
      "We dropped our entire OpenAPI spec and Go distributed log repository into RepoGPT. It pointed out three edge cases where our idempotency keys were bypassed during network splits.",
    author: "Sarah K. Lin",
    role: "Founding Engineer",
    company: "VectorDB Core",
    avatarInitials: "SL",
    avatarBg: "from-cyan-500 to-blue-600",
  },
];

export const FAQ_ITEMS = [
  {
    id: "faq-1",
    question: "Is RepoGPT free to use?",
    answer:
      "Yes. You can create isolated notebooks combining public GitHub repositories and PDF, DOCX, TXT, or Markdown specs with verified file and page citations.",
  },
  {
    id: "faq-2",
    question: "Which sources and formats are supported?",
    answer:
      "Notebooks support public https://github.com repositories (Python AST + multi-language code/text chunking) alongside PDF, DOCX, TXT, and Markdown documents.",
  },
  {
    id: "faq-3",
    question: "Is my proprietary code kept private and secure?",
    answer:
      "Absolutely. We operate under strict zero-persistence guidelines. Your code is processed in isolated, ephemeral sandboxes and is never used to train public foundation models. We provide enterprise SOC-2 Type II audit reports and self-hosted air-gapped deployment configurations.",
  },
  {
    id: "faq-4",
    question: "Which foundation models power the reasoning engine?",
    answer:
      "RepoGPT utilizes a hybrid routing pipeline combining local sentence-transformers, Ollama (Llama 3.1), Google Gemini 2.5 Flash, and Groq Llama 3.3, fine-tuned explicitly for high-order syntax parsing, deterministic call graph traversal, and zero-hallucination line indexing.",
  },
  {
    id: "faq-5",
    question: "Can I upload architecture docs, PRDs, and RFCs?",
    answer:
      "Yes. The Document Co-Pilot ingests RFCs, ADRs (Architecture Decision Records), and design specs alongside your source files, providing cross-verification to identify where reality diverges from planned specifications.",
  },
];

export const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "FAQ", href: "#faq" },
];

