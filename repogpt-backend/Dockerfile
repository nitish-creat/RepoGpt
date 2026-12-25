FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/home/appuser/.cache/huggingface \
    PORT=7860 \
    EMBEDDING_PROVIDER=local \
    EMBEDDING_DEVICE=cpu \
    EMBEDDING_BATCH_SIZE_CPU=16 \
    INGEST_MAX_CONCURRENCY=2 \
    LLM_PROVIDER=gemini \
    LLM_FALLBACK_TO_OLLAMA=false

# Install git (required for sparse repo cloning) and CA certs cleanly
RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Run as non-root user (matches Hugging Face Spaces UID 1000 convention)
RUN useradd -m -u 1000 appuser

WORKDIR /app

# Install CPU-only Python runtime dependencies first for layer caching
COPY requirements-prod.txt ./
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements-prod.txt

# Copy backend source and Alembic migrations
COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./

RUN mkdir -p /app/storage/repos /app/storage/documents /home/appuser/.cache/huggingface \
    && chown -R appuser:appuser /app /home/appuser

USER appuser

# Pre-download all-mpnet-base-v2 into the image cache so cold start stays fast
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-mpnet-base-v2')"

EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD python -c "import os, urllib.request; port = os.environ.get('PORT', '7860'); urllib.request.urlopen(f'http://127.0.0.1:{port}/health', timeout=5)"

CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860} --workers 1"]
