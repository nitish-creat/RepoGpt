# RepoGPT Design Brief (Intro page + Login) — source of truth

Scope now: ONLY the intro page (`/`) and login/signup (`/login`). The app (`/app/*`) is re-themed later; do not restyle it yet.

## 1. Principles
1. Real over fake. Every number is measured and has a source. No fake users, testimonials, logos, star counts or invented stats. Nothing is hardcoded that cannot be verified.
2. Must NOT look AI-generated. Use UI/UX fundamentals, restraint and specific copy.
3. Hierarchy first. One thing is #1 on every screen. Glow/highlight goes only to the single most important element in the viewport.

## 2. Palette (light theme + black hero)
| Role | Hex |
|---|---|
| Ink / Primary (black) | `#0A0A0A` |
| Background (warm white) | `#F5F3EF` |
| Surface | `#FFFFFF` |
| Accent (blue) | `#2563EB` |
| Accent hover | `#1D4ED8` |
| Accent on dark surfaces | `#3B82F6` / `#60A5FA` |
| Blue tint (selected, chips) | `#EFF4FF`, active border `#DBE6FE` |
| Muted text | `#6B6B6B` (never lighter on light bg) |
| Border | `#E5E2DC` |
| Semantic | success `#16A34A`, warning `#D97706`, error `#DC2626` |
| Diagram layers (muted, later) | blue, teal, violet, amber, rose, gray |

Rules: black = primary button (white text). Blue = links, focus ring, active/selected, citations, and the key number. They must not compete as two CTAs. Hero section is black (`#0A0A0A`); everything below is warm white.

## 3. Typography
- Headline/UI: Geist (or Inter Tight). Code/citations/numbers: Geist Mono (tabular numerals for stats). One accent word in headlines may use Instrument Serif italic.
- Fixed scale only: 72 / 48 / 32 / 20 / 16 / 13 px (clamp on mobile). Headline is at least 3x the subline. Line length 60 to 75 characters.
- Three text levels only: primary, secondary (muted), tertiary.

## 4. Hierarchy rules
- One hero element per screen; it is the biggest, highest-contrast, and the only one that glows.
- One solid button per screen. Others are ghost or text links.
- Whitespace is ranking: important things get the most space.
- 8px spacing grid. Hairline 1px borders. Not every element gets the same radius or shadow.
- Half-closed-eyes test: the first thing that stands out must be rank #1.

Hero ranking: 1 headline, 2 mascot + glow, 3 primary button, 4 key number (99.5%), 5 subline, 6 text link "See how it works", 7 floating cards (dim), 8 nav and "who it is for" line.
Chapter ranking: 1 visual, 2 headline, 3 number (blue), 4 benefit line.

## 5. Avoid (AI tells)
Purple/blue gradient blobs, glassmorphism everywhere, sparkle icons, icon-on-top 3-card grids, "Unlock the power of / seamless / revolutionize" copy, everything centered and symmetric, identical radius/shadow everywhere, fake testimonials/logo marquees/user counts, rainbow gradient text, emoji as icons, bouncy or fast motion.
Prefer: specific copy, real product UI, asymmetric layouts, a consistent grid, monospace for code and citations, restrained single-accent color, a real human element (founder note).

## 6. UX fundamentals
One primary CTA per screen; hover/focus/active/disabled states everywhere; visible focus rings; 44px touch targets; AA contrast; loading/empty/error states; `prefers-reduced-motion` respected (no parallax/float then); mobile first; fast load (lazy 3D, no layout shift).

## 7. Intro page structure
1. Nav: logo, Features, Results, GitHub, "Sign in" (ghost), "Get started" (primary).
2. Hero (black): what we do and who it is for. Headline: "Ask your code and documents anything. Get answers you can *verify*." Subline: "RepoGPT turns GitHub repos and documents into a notebook you can chat with. Every answer cites the exact file, line or page." Small line: "Built for developers, students and teams reading unfamiliar code and long documents." Buttons: "Get started" (primary), "See how it works" (text link). Under buttons: two key numbers in a thin row (99.5% citations verified, 88.6% right file in top 3) with tiny "measured on our eval set". Right side: a custom friendly notebook-bot mascot (built from three.js primitives, no downloaded model), restrained blue glow behind it, slow float (6 to 8 s), plus 3 floating glass cards (cited answer with `app/main.py:42` chip, PDF citation `invoice.pdf p.2`, mini mind map) with subtle mouse parallax. No "works with" pills.
3. Five story chapters (alternating left/right, scroll reveal, floating visual with slight 3D tilt on hover, exactly one highlight per visual). Each chapter = label + plain headline + one benefit line (max 25 words) + one real number:
   1. Bring everything: repo + PDF + DOCX cards merge into a notebook; hover: cards fan out. Line: "Repos and documents in one notebook. Ask across all of them." Number: a 970 MB repo cloned as 7.8 MB in 4.8 s.
   2. Ask, then verify: chat answer with citation chips; hover a chip: exact lines/page highlight in a popover (the only glow). Line: "Every answer points to the exact file and line, or page." Number: 35 questions, right file in top 3 for 88.6%.
   3. See a document's shape: mind map; hover a node: its branches light up, others dim. Line: "Understand a long document before you read it." Number: mind map of a 3-source notebook in 6.5 s.
   4. See how a repo fits together: architecture diagram; hover a module: its dependencies light up. Line: "Know where to start in an unfamiliar codebase." Number: 138 files to 19 modules and 30 dependency links in 8 s, built from real imports.
   5. Never face a blank chat: suggested questions chips + notes/briefing (chips lift on hover, tick on "Save to notes"). Line: "Start with the right questions. Keep what you learn." Number: median answer 4.6 s (p95 12.8 s), measured locally.
4. "How we measured": honest table from `docs/EVAL.md` including weaker numbers (hit@1 80%, faithful 82.9%, correct 80%), n=35, what each means, link to the full report.
5. Built by: short founder note (Nitish, B.Tech CSE student), GitHub link (https://github.com/nitish-creat/RepoGpt), open source, and a compact "What shipped" timeline derived from real merge commits.
6. Privacy line (Gemini free tier may use prompts to improve Google products; do not upload confidential data) + FAQ (short).
7. Final CTA + footer (Privacy, Terms, GitHub).

## 8. Login/signup (GitHub OAuth only, so one page)
Split layout: left black panel (logo, 3 plain benefit lines, one real number); right warm-white card with "Continue with GitHub" (black button), one-line note, Privacy and Terms links. Keep existing auth logic, redirects and error handling exactly as is.

## 9. Real numbers (single source: `lib/marketingContent.js`, must match `docs/EVAL.md` and `repogpt-backend/eval/results/latest.json`)
- Citations verified 99.5% (198 checked), fabricated 0%.
- Retrieval hit@1 80.0%, hit@3 88.6%, MRR 0.838 (n=35).
- LLM-judged faithful 82.9%, correct 80.0% (43 judged).
- Latency (measured locally): retrieval p50 0.77 s, end to end p50 4.6 s, p95 12.8 s.
- Sparse clone: 970 MB repo to 7.8 MB in 4.8 s.
- RepoGpt architecture analysis: 138 files, 19 modules, 30 links, 8 s. Mind map 6.5 s.
Time numbers carry the label "measured locally" until re-measured on production hardware.
No user counts until real. Later, only aggregate counts from the database or quotes with explicit permission.

## 10. UI3 v2 decisions (Dark-only "Inspect" concept)
- **Dark-only brand surface:** Dropped the warm-white light sections and 3D mascot. Every public brand route (`/`, `/login`, `/privacy`, `/terms`, error/404) stays strictly inside the dark hierarchy (`#07080A` canvas, `#0E1013` surface-1, `#15181D` surface-2, `#1C2027` surface-3) with clear step contrast and crisp `rgba(255,255,255,0.10)` / `0.18` borders.
- **Color discipline:** Black/surface dark + white + blue (`#2563EB` core, `#60A5FA` text/glow on dark, `rgba(37,99,235,0.14)` tint) only. Solid white CTA is reserved strictly for one primary button per viewport; blue marks only key metrics, links, focus, and the active inspected element.
- **Scroll & inspect concept:** Hero features real source lines from this repo (`lib/inspectSnippets.js`, line-parity tested) revealed through a CSS custom-property spotlight (`--mx`, `--my`) plus a 5-scene pinned dark product walkthrough built with GSAP + ScrollTrigger + Lenis and custom SVG mockups (zero `@xyflow/react` or `three`).
- **Motion discipline & accessibility:** One subtle ambient interaction only on the hero; scroll-driven transitions ease cleanly (`cubic-bezier(0.16, 1, 0.3, 1)`), pause off-screen or when tab is hidden, disable custom cursor/magnetic/pinning under `prefers-reduced-motion: reduce` and touch pointers, and keep every scene's copy mounted cleanly in the DOM.
