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
    title: "In-Browser Code Canvas",
    description:
      "Explore indexed folders natively with split-diff overlays, jump-to-definition, and multi-file referencing without cloning hundreds of gigabytes.",
    badge: "Zero-clone folder tree",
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
    title: "Paste a Repo URL",
    description:
      "Provide any public or private GitHub, GitLab, or Bitbucket link. Drag in architectural PDFs, PRDs, or OpenAPI schemas.",
    badge: "https://github.com/vllm-project/vllm",
    color: "text-secondary",
    bgColor: "bg-secondary/20",
  },
  {
    step: 2,
    title: "AST & Vector Synthesis",
    description:
      "RepoGPT parses call hierarchies, symbol signatures, and cross-crate links into a real-time semantic query graph in under 30 seconds.",
    badge: "Indexing symbols: 100% Complete",
    color: "text-primary",
    bgColor: "bg-primary/20",
  },
  {
    step: 3,
    title: "Ask & Verify Code",
    description:
      "Query system interactions, trace bugs across microservices, generate tests, and step through algorithms with exact line citations.",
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
      "Yes. The community tier is completely free and allows you to index unlimited public GitHub repositories, run up to 250 verified citation queries daily, and analyze PDF, DOCX, TXT, or Markdown specs without entering a payment method.",
  },
  {
    id: "faq-2",
    question: "Which repository hosts and formats are supported?",
    answer:
      "RepoGPT natively connects with GitHub, GitLab, Bitbucket, and self-hosted Enterprise instances via OAuth or access tokens. We parse 40+ programming languages (including Rust, Go, Python, TypeScript, Java, and C/C++) along with markdown documentation, OpenAPI schemas, and PDF architectural specs.",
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

