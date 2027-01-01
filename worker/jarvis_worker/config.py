"""Worker configuration loaded from environment variables (or a local .env)."""

from __future__ import annotations

import os
from dataclasses import dataclass

try:
    from dotenv import load_dotenv
except ImportError:  # python-dotenv is optional
    load_dotenv = None


class ConfigError(RuntimeError):
    pass


def _required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value or value.startswith("YOUR_") or "YOUR_PROJECT_REF" in value:
        raise ConfigError(f"{name} is not set. Copy .env.example to .env and fill it in.")
    return value


def _int(name: str, default: int, minimum: int, maximum: int) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise ConfigError(f"{name} must be an integer") from exc
    if not minimum <= value <= maximum:
        raise ConfigError(f"{name} must be between {minimum} and {maximum}")
    return value


@dataclass(frozen=True)
class WorkerConfig:
    supabase_url: str
    supabase_anon_key: str
    worker_email: str
    worker_password: str
    poll_interval_seconds: int
    lease_seconds: int
    worker_name: str
    log_level: str

    @classmethod
    def load(cls, env_file: str | None = None) -> "WorkerConfig":
        if load_dotenv is not None:
            load_dotenv(env_file) if env_file else load_dotenv()

        if os.environ.get("SUPABASE_SERVICE_ROLE_KEY"):
            # Refuse to run with a privileged key present in the worker environment.
            raise ConfigError(
                "SUPABASE_SERVICE_ROLE_KEY must not be set on a worker. "
                "Remove it; the worker uses the anon key and its own login."
            )

        return cls(
            supabase_url=_required("SUPABASE_URL").rstrip("/"),
            supabase_anon_key=_required("SUPABASE_ANON_KEY"),
            worker_email=_required("WORKER_EMAIL"),
            worker_password=_required("WORKER_PASSWORD"),
            poll_interval_seconds=_int("WORKER_POLL_INTERVAL_SECONDS", 5, 1, 3600),
            lease_seconds=_int("WORKER_LEASE_SECONDS", 300, 30, 3600),
            worker_name=os.environ.get("WORKER_NAME", "windows-worker-1").strip() or "windows-worker-1",
            log_level=os.environ.get("WORKER_LOG_LEVEL", "INFO").strip().upper() or "INFO",
        )
