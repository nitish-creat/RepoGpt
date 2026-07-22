# RepoGPT UI

Next.js + Tailwind CSS v4 frontend for RepoGPT, connected to the FastAPI backend.

## Setup

npm install
copy .env.local.example .env.local     (Windows)
cp .env.local.example .env.local        (Mac/Linux)
npm run dev

Open http://localhost:3000

## Backend must be running

This frontend calls a FastAPI backend at the URL set in .env.local
(NEXT_PUBLIC_API_URL, defaults to http://localhost:8000). Start the
backend first — see repogpt-backend/README.md.

## How it connects

1. Landing page (/) — validates the GitHub URL, then navigates to /processing
2. /processing — calls POST /api/ingest/repo (runs all 6 ingestion phases on
   the backend), shows progress, then redirects to /chat with the returned repo_id
3. /chat — calls POST /api/query for every message, shows the real answer,
   its sources (file + line numbers), and whether citations were verified

lib/api.js is the single place that talks to the backend — all fetch calls
and error handling for the backend live there.

## Pages
- / — Landing page (repo URL input)
- /processing — Repo ingestion (now calls the real backend)
- /chat — Real chat, wired to /api/query
- /explorer — File explorer + code viewer (still uses local/static demo data)
- /architecture — Auto-generated architecture diagram (still static demo data)
- /pr-review — AI PR review assistant (still static demo data)

## Notes
- /explorer, /architecture, /pr-review are not wired to the backend yet —
  the backend doesn't have endpoints for those features (file browsing,
  architecture detection, PR review) built yet. / and /chat are fully live.
- Icons use lucide-react.
