# Antigravity Prompt — Build the Intro Page from Stitch + Re-route the App

Read `RepoGPT_Project_Handoff.md` first. Role: senior Next.js frontend engineer.

## Source design
Use the Stitch MCP tools to fetch the project **"RepoGPT Marketing Landing Page"** (Project ID `11924420774774525971`, Desktop). List its screens, pull the screen HTML/CSS (and the mobile/tablet variants if present), and treat it as the pixel reference. If any section is missing from the Stitch output, build it per the section list below.

## Task A — Routing change (do this FIRST, carefully)
Goal: `/` becomes the marketing intro page. The current repo-URL landing ("Talk to your codebase") moves to `/app`.
1. Move the current `app/page.js` (and any landing-only components) to `app/app/page.js` with ZERO UI change. Keep its logic as-is: ingest call, `?new=true` bypass, smart redirect to the most recent chat, Suspense around `useSearchParams`, hydration-safe `useEffect` storage reads.
2. Update EVERY reference that pointed to `/` for "start a new chat":
   - `Sidebar` "New Branch" → `/app?new=true`
   - any `router.push("/")` / `router.replace("/")` / `<Link href="/">` in processing, chat, error states, history delete-last-chat fallback, logo links, etc. → decide per case: app-internal flows go to `/app`; only the public logo/brand link on marketing pages goes to `/`.
   - grep the whole `repogpt-ui` for `"/"`, `'/'`, `href="/"`, `?new=true` and list what you changed.
3. Layout check: if the root layout wraps pages with the app Sidebar/TopNav, use route groups so the intro page renders WITHOUT them: `app/(marketing)/page.js` for `/` (own layout: marketing navbar + footer) and `app/(app)/...` for the product routes — only if needed; otherwise keep the structure simple. Don't break existing URLs (`/app`, `/chat`, `/processing`, `/explorer`, `/dsa`, etc.).
4. Intro page `/` must NOT auto-redirect. A returning user who clicks "Get started"/"Open app" goes to `/app`, which already smart-redirects them to their last chat.
5. Verify both cases by reasoning + manual run: (a) new user: `/` → intro → "Get started" → `/app` landing; (b) returning user: `/` → intro → "Open app" → `/app` → redirected to last chat; "New Branch" → `/app?new=true` shows repo input without bouncing.

## Task B — Build the intro page (convert Stitch → Next.js)
Create `app/(marketing)/page.js` (or `app/page.js` if no groups) + small components under `components/marketing/`: `Navbar`, `Hero`, `ChatMockup`, `LogoMarquee`, `StatsRow`, `Features`, `HowItWorks`, `DsaSpotlight`, `Testimonials`, `Faq`, `FinalCta`, `Footer`, plus a `GlassButton` and `Reveal` (scroll-reveal) helper.

Sections in order: sticky glass navbar → hero (H1 "Talk to your codebase.", two glass CTAs, animated chat mockup with typing + citation chips) → logo marquee + 3 count-up stats → 6 feature cards → 3-step how-it-works → DSA Lab spotlight (looping SVG/CSS animation) → testimonials → FAQ accordion → final CTA → footer.

CTA wiring: "Start for free" / "Get started" / final CTA → `/app` (use `Link`). "Watch demo" → smooth-scroll to the chat mockup section (or open a simple modal; no external video). "DSA Lab" links → `/dsa`. Nav anchors (Features, How it works, DSA Lab, FAQ) smooth-scroll to section ids. "Sign in" → render as disabled/“Coming soon” (no auth exists yet; don't fake a login page). GitHub icon → `https://github.com/nitish-creat/RepoGPT` (verify repo name in the project; otherwise use the profile URL `https://github.com/nitish-creat`).

Design fidelity: match the Stitch output (dark `#07070D`, violet/indigo/cyan accents, glass panels `backdrop-blur`, glossy glass buttons with hover shine, generous spacing, 1200px container). Reuse `globals.css` tokens where they exist; add new marketing-only tokens/classes in a clearly commented block (don't alter existing token values — the app depends on them). Fonts via `next/font` (Inter + JetBrains Mono) scoped so app pages don't change.

Animations: CSS/IntersectionObserver only (no new heavy libs; framer-motion is acceptable ONLY if already installed). Scroll reveal once per element, count-up when visible, marquee pauses on hover, orb drift 20–30s, hover lift/glow on cards, nav shadow after scroll. Honor `prefers-reduced-motion` (disable all of these). No layout shift; animations use transform/opacity only.

Placeholder content: logos/testimonials/stats are FICTIONAL sample content. Put them in ONE file `lib/marketingContent.js` with a top comment "SAMPLE CONTENT — replace with real data before public launch", and render a tiny "Sample data" note in the footer only in `process.env.NODE_ENV !== "production"`. Do not use real company logos or real people's photos; avatars = generated initials/gradients.

## Hard rules (project gotchas)
- NEVER use named `max-w-sm/md/lg/xl` or `w-sm/md/lg` — custom spacing tokens hijack them. Arbitrary values only (`max-w-[1200px]`, `max-w-[32rem]`).
- Browser storage / `window` / `document` only inside `useEffect` or handlers; no reads in render or `useState` initializers (hydration). IntersectionObserver and scroll listeners only in effects with cleanup.
- Internal navigation via `next/link`; never raw `<a href>` for internal routes.
- Any `useSearchParams` needs a Suspense boundary.
- Don't touch backend, `lib/dsa/*`, or chat/explorer logic.
- Secrets: nothing to add; no API keys in frontend.

## SEO / finish
- `metadata` export for `/`: title "RepoGPT — Chat with any codebase", description, Open Graph + Twitter tags, canonical, `theme-color`. Add a simple `app/icon` if missing.
- Semantic landmarks (`header/main/section/footer`), one `h1`, alt text, AA contrast, focus-visible rings, keyboard-accessible accordion (`button`, `aria-expanded`, `aria-controls`), mobile menu with focus trap + Esc to close.
- Responsive at 1440 / 768 / 375, no horizontal scroll, 16px mobile gutters, full-width buttons on mobile.
- Performance: no layout shift, lazy-render below-fold animations, images/SVG optimized (`next/image` where raster), Lighthouse Performance ≥ 90 and Accessibility ≥ 95 on desktop (report actual numbers).

## Acceptance checklist
1. `/` shows the intro page with no sidebar/app chrome; `/app` shows the old landing unchanged.
2. All CTAs/anchors work; no dead links; "Sign in" clearly disabled.
3. New-user and returning-user flows verified (Task A.5); "New Branch" works; no redirect loops.
4. Previously fixed items intact: chat restore/persist, Previous Chats list, delete menu, DSA Lab, document upload.
5. No hydration warnings or console errors on `/`, `/app`, `/chat`, `/dsa`.
6. `npm run build` passes clean; existing tests still pass.

## Final report
Files created/moved/changed · full list of route references updated · deviations from Stitch and why · Lighthouse numbers · screenshots at 1440 and 375 (full page).
