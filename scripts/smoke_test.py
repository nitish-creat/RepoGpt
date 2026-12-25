"""
Minimal smoke test against a deployed (or local) RepoGPT FastAPI backend.

Checks public endpoints only (no authentication tokens required or printed):
  1. GET /health        -> {"status": "ok"} (retries for HF Spaces cold start)
  2. GET /ready         -> {"status": "ready", "database": "connected"}
  3. GET /api/llm/status -> provider/model/booleans (asserts no secret leakage)

Usage:
  python scripts/smoke_test.py https://<user>-<space>.hf.space
"""

import json
import sys
import time
import urllib.error
import urllib.request


def _fetch_json(url: str, timeout: int = 15) -> tuple[int, dict]:
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        status = getattr(resp, "status", 200)
        body = resp.read().decode("utf-8")
        return status, json.loads(body)


def wait_for_health(base_url: str, *, max_wait_seconds: int = 75) -> dict:
    deadline = time.monotonic() + max_wait_seconds
    attempt = 0
    last_err = None
    while time.monotonic() <= deadline:
        attempt += 1
        try:
            status, payload = _fetch_json(f"{base_url}/health", timeout=15)
            if status == 200 and payload.get("status") == "ok":
                print(f"[PASS] GET /health (attempt {attempt}) -> {payload}")
                return payload
            last_err = f"Unexpected /health status={status} body={payload}"
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            last_err = str(exc)
        print(f"[WAIT] /health not ready yet (attempt {attempt}): {last_err}")
        time.sleep(5)
    raise RuntimeError(f"/health failed within {max_wait_seconds}s: {last_err}")


def check_ready(base_url: str) -> dict:
    status, payload = _fetch_json(f"{base_url}/ready", timeout=15)
    if status != 200 or payload.get("status") != "ready":
        raise RuntimeError(f"GET /ready failed: status={status} payload={payload}")
    print(f"[PASS] GET /ready -> {payload}")
    return payload


def check_llm_status(base_url: str) -> dict:
    status, payload = _fetch_json(f"{base_url}/api/llm/status", timeout=15)
    if status != 200:
        raise RuntimeError(f"GET /api/llm/status failed: status={status}")
    expected_keys = {"provider", "model", "configured", "fallback_enabled"}
    if not expected_keys.issubset(payload.keys()):
        raise RuntimeError(f"Missing keys in /api/llm/status: {payload}")
    if not isinstance(payload["configured"], bool) or not isinstance(
        payload["fallback_enabled"], bool
    ):
        raise RuntimeError(f"Expected boolean flags in /api/llm/status: {payload}")
    # Ensure keys are strictly metadata fields (never secret tokens)
    serialized = json.dumps(payload)
    for bad in ("api_key", "AIza", "gsk_", "postgres://", "postgresql"):
        if bad in serialized:
            raise RuntimeError("Unexpected sensitive marker detected in /api/llm/status")
    print(f"[PASS] GET /api/llm/status -> {payload}")
    return payload


def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help"):
        print("Usage: python scripts/smoke_test.py <backend_url>")
        return 0 if len(sys.argv) >= 2 else 2

    base_url = sys.argv[1].strip().rstrip("/")
    if not base_url.startswith(("http://", "https://")):
        print("Error: backend_url must start with http:// or https://", file=sys.stderr)
        return 2

    print(f"Running RepoGPT smoke test against {base_url}...")
    try:
        wait_for_health(base_url)
        check_ready(base_url)
        check_llm_status(base_url)
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        return 1

    print("All backend smoke checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
