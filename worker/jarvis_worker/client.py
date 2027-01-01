"""Minimal Supabase HTTP client for the worker (Auth + RPC + Edge Functions).

Uses only the anon key plus the worker user's session. Never the service-role key.
"""

from __future__ import annotations

import logging
import time
from typing import Any

import requests

log = logging.getLogger("jarvis_worker.client")


class SupabaseError(RuntimeError):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


class WorkerClient:
    def __init__(self, url: str, anon_key: str, email: str, password: str, timeout: float = 20.0):
        self.url = url
        self.anon_key = anon_key
        self._email = email
        self._password = password
        self.timeout = timeout
        self._access_token: str | None = None
        self._refresh_token: str | None = None
        self._expires_at: float = 0.0
        self.session = requests.Session()

    # -- auth ---------------------------------------------------------------

    def sign_in(self) -> None:
        resp = self.session.post(
            f"{self.url}/auth/v1/token",
            params={"grant_type": "password"},
            headers={"apikey": self.anon_key, "Content-Type": "application/json"},
            json={"email": self._email, "password": self._password},
            timeout=self.timeout,
        )
        self._store_session(resp, "sign-in")
        log.info("signed in as worker user")

    def _refresh(self) -> None:
        if not self._refresh_token:
            self.sign_in()
            return
        resp = self.session.post(
            f"{self.url}/auth/v1/token",
            params={"grant_type": "refresh_token"},
            headers={"apikey": self.anon_key, "Content-Type": "application/json"},
            json={"refresh_token": self._refresh_token},
            timeout=self.timeout,
        )
        if resp.status_code >= 400:
            log.warning("token refresh failed (%s); signing in again", resp.status_code)
            self.sign_in()
            return
        self._store_session(resp, "refresh")

    def _store_session(self, resp: requests.Response, what: str) -> None:
        if resp.status_code >= 400:
            raise SupabaseError(f"{what} failed with HTTP {resp.status_code}", resp.status_code)
        data = resp.json()
        self._access_token = data["access_token"]
        self._refresh_token = data.get("refresh_token")
        expires_in = int(data.get("expires_in", 3600))
        self._expires_at = time.time() + max(expires_in - 60, 30)

    def _token(self) -> str:
        if not self._access_token or time.time() >= self._expires_at:
            if self._access_token:
                self._refresh()
            else:
                self.sign_in()
        assert self._access_token is not None
        return self._access_token

    def _headers(self) -> dict[str, str]:
        return {
            "apikey": self.anon_key,
            "Authorization": f"Bearer {self._token()}",
            "Content-Type": "application/json",
        }

    def _post(self, path: str, payload: dict[str, Any]) -> Any:
        resp = self.session.post(f"{self.url}{path}", headers=self._headers(), json=payload, timeout=self.timeout)
        if resp.status_code == 401:
            # Session may have been revoked; re-authenticate once and retry.
            self._access_token = None
            resp = self.session.post(f"{self.url}{path}", headers=self._headers(), json=payload, timeout=self.timeout)
        if resp.status_code >= 400:
            raise SupabaseError(f"POST {path} failed with HTTP {resp.status_code}: {resp.text[:300]}", resp.status_code)
        if not resp.content:
            return None
        return resp.json()

    # -- task API -----------------------------------------------------------

    def claim_next_task(self, lease_seconds: int) -> dict[str, Any] | None:
        """Atomically claim the next queued task. Returns None if the queue is empty."""
        data = self._post("/rest/v1/rpc/claim_next_task", {"p_lease_seconds": lease_seconds})
        # A composite NULL is returned by PostgREST as null or as an object of nulls.
        if not data or not isinstance(data, dict) or not data.get("id"):
            return None
        return data

    def extend_lease(self, task_id: str, lease_seconds: int) -> None:
        self._post("/rest/v1/rpc/extend_task_lease", {"p_task_id": task_id, "p_lease_seconds": lease_seconds})

    def report_result(
        self,
        task_id: str,
        status: str,
        result: dict[str, Any] | None = None,
        error: str | None = None,
    ) -> Any:
        if status not in ("succeeded", "failed"):
            raise ValueError("status must be succeeded or failed")
        return self._post(
            "/functions/v1/worker-report",
            {"task_id": task_id, "status": status, "result": result, "error": error},
        )
