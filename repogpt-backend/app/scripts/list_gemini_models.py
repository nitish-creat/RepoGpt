"""
Lists available Google Gemini models for the configured API key without printing or leaking the key.

Usage:
    cd repogpt-backend
    python -m app.scripts.list_gemini_models
"""

import sys
from app.core.config import settings, is_valid_key


def main():
    if not is_valid_key(settings.gemini_api_key):
        print("\n❌ Error: GEMINI_API_KEY is not set or is a placeholder in repogpt-backend/.env.")
        print("Please obtain an API key from Google AI Studio (https://aistudio.google.com/)")
        print("and add it to repogpt-backend/.env as GEMINI_API_KEY=<your_key>.\n")
        sys.exit(1)

    try:
        from google import genai
    except ImportError:
        print("\n❌ Error: google-genai SDK is not installed in the current environment.")
        print("Run: pip install google-genai\n")
        sys.exit(1)

    print("\nConnecting to Google AI Studio with configured key (key is kept hidden)...")
    try:
        client = genai.Client(api_key=settings.gemini_api_key)
        all_models = list(client.models.list())
    except Exception as e:
        print(f"\n❌ Error contacting Google AI Studio: {e}")
        print("Verify your network connection and that the GEMINI_API_KEY is valid.\n")
        sys.exit(1)

    print("\nAvailable Gemini Models in your Google AI Studio account:")
    print("=" * 65)
    print(f"{'Model ID':<35} | {'Recommended For':<25}")
    print("-" * 65)

    flash_models = []
    other_models = []

    for m in all_models:
        name = m.name.replace("models/", "")
        # Filter for text/chat models
        if "gemini" in name.lower():
            if "flash" in name.lower():
                flash_models.append(name)
            else:
                other_models.append(name)

    recommended = "gemini-3.5-flash-lite"

    for name in flash_models:
        rec_tag = "⭐ DEFAULT (Fast & Cheap)" if name == recommended else "Fast Inference"
        print(f"{name:<35} | {rec_tag:<25}")

    for name in other_models:
        print(f"{name:<35} | {'General / Reasoning':<25}")

    print("=" * 65)
    print(f"\nCurrently configured GEMINI_MODEL: {settings.gemini_model}")
    print("To use a different model, update GEMINI_MODEL=<model_id> in repogpt-backend/.env\n")


if __name__ == "__main__":
    main()

