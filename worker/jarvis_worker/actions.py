"""Allow-listed actions the worker can execute.

The worker never executes free-form commands, shell strings, or code from a task.
A task names an action; only actions registered here can run. Keep this registry
in sync with public.action_catalog and supabase/functions/_shared/task_schema.ts.
"""

from __future__ import annotations

import platform
import socket
import sys
from datetime import datetime, timezone
from typing import Any, Callable

from .social import social_delete_post, social_publish_post, social_update_account

Action = Callable[[dict[str, Any]], dict[str, Any]]


class UnknownAction(Exception):
    pass


class InvalidArgs(Exception):
    pass


def system_ping(args: dict[str, Any]) -> dict[str, Any]:
    extra = set(args) - {"message"}
    if extra:
        raise InvalidArgs(f"unexpected args: {sorted(extra)}")
    message = args.get("message")
    if message is not None and (not isinstance(message, str) or len(message) > 200):
        raise InvalidArgs("message must be a string of at most 200 characters")
    return {
        "pong": True,
        "message": message,
        "worker_time_utc": datetime.now(timezone.utc).isoformat(),
    }


def system_info(args: dict[str, Any]) -> dict[str, Any]:
    if args:
        raise InvalidArgs("system.info does not accept arguments")
    return {
        "hostname": socket.gethostname(),
        "os": platform.system(),
        "os_release": platform.release(),
        "os_version": platform.version(),
        "architecture": platform.machine(),
        "python_version": sys.version.split()[0],
    }


REGISTRY: dict[str, Action] = {
    "system.ping": system_ping,
    "system.info": system_info,
    "social.publish_post": social_publish_post,
    "social.delete_post": social_delete_post,
    "social.update_account": social_update_account,
}


def execute(action: str, args: dict[str, Any] | None) -> dict[str, Any]:
    handler = REGISTRY.get(action)
    if handler is None:
        raise UnknownAction(f"action {action!r} is not allow-listed on this worker")
    if args is None:
        args = {}
    if not isinstance(args, dict):
        raise InvalidArgs("args must be an object")
    try:
        return handler(args)
    except ValueError as exc:
        raise InvalidArgs(str(exc)) from exc
