import logging

from app.core.config import Settings, settings
from app.db.session import get_postgres_connect_args, validate_db_startup


def test_cpu_batch_size_and_pooler_connect_args():
    assert settings.embedding_batch_size_cpu == 16
    assert settings.embedding_batch_size_cpu < settings.embedding_batch_size_gpu

    assert get_postgres_connect_args("postgresql+psycopg://u:p@host:5432/db") == {
        "prepare_threshold": None
    }
    assert get_postgres_connect_args("postgres://u:p@host:6543/db") == {
        "prepare_threshold": None
    }
    assert get_postgres_connect_args("sqlite:///./local.db") == {}
    assert get_postgres_connect_args(None) == {}


def test_cors_origins_strips_wildcard_and_startup_warnings_do_not_leak(monkeypatch, caplog):
    s = Settings(
        cors_origins="https://app.example.com, *, http://localhost:3000",
        database_url="postgresql+psycopg://postgres.proj:super_secret_pw@aws-0.pooler.supabase.com:5432/postgres",
        supabase_url="https://your-project-ref.supabase.co",
    )
    assert s.cors_origins_list == ["https://app.example.com", "http://localhost:3000"]
    assert "*" not in s.cors_origins_list
    assert s.is_supabase_configured is False

    monkeypatch.setattr(settings, "database_url", None)
    monkeypatch.setattr(settings, "supabase_url", "")
    monkeypatch.setattr(settings, "cors_origins", "*,https://app.example.com")

    with caplog.at_level(logging.WARNING):
        validate_db_startup()

    assert "DATABASE_URL is not configured" in caplog.text
    assert "SUPABASE_URL is not configured" in caplog.text
    assert "Wildcard '*'" in caplog.text
    assert "super_secret_pw" not in caplog.text
