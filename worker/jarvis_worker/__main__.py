"""JARVIS Core Windows worker entry point.

Loop: sign in -> claim next queued task -> run allow-listed action -> report result.
"""

from __future__ import annotations

import logging
import signal
import sys
import time
from types import FrameType

import requests

from . import actions
from .client import SupabaseError, WorkerClient
from .config import ConfigError, WorkerConfig

log = logging.getLogger("jarvis_worker")

_stop = False


def _handle_signal(signum: int, _frame: FrameType | None) -> None:
    global _stop
    log.info("received signal %s, stopping after current task", signum)
    _stop = True


def run_once(client: WorkerClient, cfg: WorkerConfig) -> bool:
    """Claim and process at most one task. Returns True if a task was processed."""
    task = client.claim_next_task(cfg.lease_seconds)
    if task is None:
        return False

    task_id = task["id"]
    action = task.get("action", "")
    log.info("claimed task %s action=%s attempt=%s", task_id, action, task.get("attempts"))

    try:
        result = actions.execute(action, task.get("args"))
    except (actions.UnknownAction, actions.InvalidArgs) as exc:
        log.warning("task %s rejected: %s", task_id, exc)
        client.report_result(task_id, "failed", error=str(exc))
        return True
    except Exception as exc:  # action bug: report failure, keep the worker alive
        log.exception("task %s raised", task_id)
        client.report_result(task_id, "failed", error=f"{type(exc).__name__}: {exc}"[:4000])
        return True

    client.report_result(task_id, "succeeded", result=result)
    log.info("task %s succeeded", task_id)
    return True


def main() -> int:
    try:
        cfg = WorkerConfig.load()
    except ConfigError as exc:
        print(f"configuration error: {exc}", file=sys.stderr)
        return 2

    logging.basicConfig(
        level=getattr(logging, cfg.log_level, logging.INFO),
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    client = WorkerClient(cfg.supabase_url, cfg.supabase_anon_key, cfg.worker_email, cfg.worker_password)
    log.info("starting %s, polling every %ss", cfg.worker_name, cfg.poll_interval_seconds)

    backoff = cfg.poll_interval_seconds
    while not _stop:
        try:
            worked = run_once(client, cfg)
            backoff = cfg.poll_interval_seconds
            if worked:
                continue  # drain the queue before sleeping
        except (SupabaseError, requests.RequestException) as exc:
            log.error("worker error: %s", exc)
            backoff = min(backoff * 2, 300)
        except Exception:
            log.exception("unexpected worker error")
            backoff = min(backoff * 2, 300)

        # Sleep in small steps so shutdown signals are handled promptly.
        slept = 0.0
        while not _stop and slept < backoff:
            time.sleep(min(0.5, backoff - slept))
            slept += 0.5

    log.info("worker stopped")
    return 0


if __name__ == "__main__":
    sys.exit(main())
