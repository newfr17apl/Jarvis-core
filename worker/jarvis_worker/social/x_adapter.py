"""X (Twitter) API v2 publish & media upload adapter.

Authentication (read from environment variables, never hardcoded):
  Option A — OAuth 2.0 User Context (recommended for v2 tweets):
    X_OAUTH2_ACCESS_TOKEN
  Option B — OAuth 1.0a User Context (supports v2 tweets + v1.1 media upload):
    X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_TOKEN_SECRET
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import time
import urllib.parse
from pathlib import Path
from typing import Any

import requests

from .base import PublishRequest, PublishResult, SocialApiError, SocialConfigError

X_TWEETS_URL = "https://api.x.com/2/tweets"
X_MEDIA_UPLOAD_URL = "https://upload.twitter.com/1.1/media/upload.json"


def _percent_encode(value: str) -> str:
    return urllib.parse.quote(str(value), safe="~")


def _oauth1_header(
    method: str,
    url: str,
    consumer_key: str,
    consumer_secret: str,
    token: str,
    token_secret: str,
    extra_params: dict[str, str] | None = None,
) -> str:
    oauth_params = {
        "oauth_consumer_key": consumer_key,
        "oauth_nonce": secrets.token_hex(16),
        "oauth_signature_method": "HMAC-SHA1",
        "oauth_timestamp": str(int(time.time())),
        "oauth_token": token,
        "oauth_version": "1.0",
    }
    all_params = dict(oauth_params)
    if extra_params:
        all_params.update(extra_params)

    param_str = "&".join(
        f"{_percent_encode(k)}={_percent_encode(v)}"
        for k, v in sorted(all_params.items())
    )
    base_str = "&".join([
        method.upper(),
        _percent_encode(url),
        _percent_encode(param_str),
    ])
    signing_key = f"{_percent_encode(consumer_secret)}&{_percent_encode(token_secret)}"
    digest = hmac.new(signing_key.encode("utf-8"), base_str.encode("utf-8"), hashlib.sha1).digest()
    oauth_params["oauth_signature"] = base64.b64encode(digest).decode("ascii")

    header_parts = ", ".join(
        f'{_percent_encode(k)}="{_percent_encode(v)}"'
        for k, v in sorted(oauth_params.items())
    )
    return f"OAuth {header_parts}"


class XAdapter:
    platform = "x"

    def __init__(self, timeout_seconds: int = 30) -> None:
        self.timeout = timeout_seconds

    def _auth_header(self, method: str, url: str) -> str:
        oauth2 = os.environ.get("X_OAUTH2_ACCESS_TOKEN", "").strip()
        if oauth2:
            return f"Bearer {oauth2}"

        keys = {
            name: os.environ.get(name, "").strip()
            for name in ("X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_TOKEN_SECRET")
        }
        missing = [k for k, v in keys.items() if not v]
        if missing:
            raise SocialConfigError(
                "X credentials not configured. Set X_OAUTH2_ACCESS_TOKEN or all of: "
                + ", ".join(missing)
            )
        return _oauth1_header(
            method,
            url,
            keys["X_API_KEY"],
            keys["X_API_SECRET"],
            keys["X_ACCESS_TOKEN"],
            keys["X_ACCESS_TOKEN_SECRET"],
        )

    def _upload_media(self, media_ref: str) -> str:
        """Upload a local file or remote media URL via X v1.1 media/upload.json."""
        keys = {
            name: os.environ.get(name, "").strip()
            for name in ("X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_TOKEN_SECRET")
        }
        if any(not v for v in keys.values()):
            raise SocialConfigError(
                "X media upload requires OAuth 1.0a env vars: "
                "X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_TOKEN_SECRET"
            )

        if media_ref.startswith(("http://", "https://")):
            dl = requests.get(media_ref, timeout=self.timeout)
            dl.raise_for_status()
            media_bytes = dl.content
        else:
            path = Path(media_ref)
            if not path.is_file():
                raise SocialApiError(f"Media file not found: {media_ref}")
            media_bytes = path.read_bytes()

        auth = _oauth1_header(
            "POST",
            X_MEDIA_UPLOAD_URL,
            keys["X_API_KEY"],
            keys["X_API_SECRET"],
            keys["X_ACCESS_TOKEN"],
            keys["X_ACCESS_TOKEN_SECRET"],
        )
        resp = requests.post(
            X_MEDIA_UPLOAD_URL,
            headers={"Authorization": auth},
            files={"media": media_bytes},
            timeout=self.timeout,
        )
        if not resp.ok:
            raise SocialApiError(f"X media upload failed ({resp.status_code}): {resp.text[:300]}")
        media_id = resp.json().get("media_id_string")
        if not media_id:
            raise SocialApiError("X media upload response missing media_id_string")
        return str(media_id)

    def publish(self, req: PublishRequest) -> PublishResult:
        text = req.caption.strip()
        if not text:
            raise SocialApiError("X post caption cannot be empty")
        if len(text) > 280:
            text = text[:279].rstrip() + "…"

        payload: dict[str, Any] = {"text": text}
        if req.media_urls:
            media_ids = [self._upload_media(url) for url in req.media_urls[:4]]
            payload["media"] = {"media_ids": media_ids}

        headers = {
            "Authorization": self._auth_header("POST", X_TWEETS_URL),
            "Content-Type": "application/json",
        }
        resp = requests.post(X_TWEETS_URL, headers=headers, json=payload, timeout=self.timeout)
        if not resp.ok:
            raise SocialApiError(f"X create post failed ({resp.status_code}): {resp.text[:300]}")

        data = resp.json().get("data", {})
        post_id = str(data.get("id", ""))
        if not post_id:
            raise SocialApiError("X API response missing data.id")
        return PublishResult(
            platform=self.platform,
            external_post_id=post_id,
            external_url=f"https://x.com/i/web/status/{post_id}",
            raw=data,
        )

    def delete(self, external_post_id: str) -> dict[str, Any]:
        url = f"{X_TWEETS_URL}/{urllib.parse.quote(external_post_id, safe='')}"
        headers = {"Authorization": self._auth_header("DELETE", url)}
        resp = requests.delete(url, headers=headers, timeout=self.timeout)
        if not resp.ok:
            raise SocialApiError(f"X delete post failed ({resp.status_code}): {resp.text[:300]}")
        return {"ok": True, "platform": self.platform, "deleted": True, "id": external_post_id}

    def update_account(self, changes: dict[str, Any]) -> dict[str, Any]:
        raise SocialApiError(
            "X profile updates are not supported over X API v2; update bio/banner via X Settings "
            f"or an OAuth 1.0a v1.1 endpoint (requested fields: {sorted(changes)})"
        )
