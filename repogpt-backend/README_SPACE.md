---
title: RepoGPT API
emoji: 🧠
colorFrom: purple
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# RepoGPT Backend (Hugging Face Space Template)

> **Template note:** Copy the YAML front-matter above (`--- ... app_port: 7860 ... ---`) to `README.md` at the root of your Hugging Face Space repository (when pushing `repogpt-backend/` as the Space root).

## Quick Setup Checklist

1. Create a Docker Space on Hugging Face (`SDK = Docker`, `Free CPU basic · 16 GB RAM`, port `7860`).
2. Add **Space Secrets**:
   - `DATABASE_URL` — Supabase **Session pooler** IPv4 URL (port `5432`, `postgresql+psycopg://...`)
   - `SUPABASE_URL` — `https://<project_ref>.supabase.co`
   - `GEMINI_API_KEY` — Google AI Studio API key
   - Optional: `GROQ_API_KEY`, `SUPABASE_JWT_SECRET`
3. Add **Space Variables**:
   - `LLM_PROVIDER=gemini`
   - `LLM_FALLBACK_TO_OLLAMA=false`
   - `EMBEDDING_PROVIDER=local`
   - `EMBEDDING_DEVICE=cpu`
   - `EMBEDDING_BATCH_SIZE_CPU=16`
   - `INGEST_MAX_CONCURRENCY=2`
   - `CORS_ORIGINS=https://your-frontend.vercel.app`
4. Keep **Free CPU sleep** behavior in mind: idle Spaces go to sleep and take ~30–60s to wake on the first request (`GET /health`).
