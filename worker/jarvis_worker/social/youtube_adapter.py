"""YouTube Data API v3 publish & metadata adapter.

Authentication (read from environment variables, never hardcoded):
  GOOGLE_CLIENT_ID
  GOOGLE_CLIENT_SECRET
  YOUTUBE_REFRESH_TOKEN
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import requests

from .base import PublishRequest, PublishResult, SocialApiError, SocialConfigError

GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
YOUTUBE_UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos"
YOUTUBE_VIDEOS_URL = "https://www.googleapis.com/youtube/v3/videos"


class YouTubeAdapter:
    platform = "youtube"

    def __init__(self, timeout_seconds: int = 120) -> None:
        self.timeout = timeout_seconds

    def _access_token(self) -> str:
        env = {
            name: os.environ.get(name, "").strip()
            for name in ("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN")
        }
        missing = [k for k, v in env.items() if not v]
        if missing:
            raise SocialConfigError(
                "YouTube credentials not configured. Missing env vars: " + ", ".join(missing)
            )

        resp = requests.post(
            GOOGLE_TOKEN_URL,
            data={
                "client_id": env["GOOGLE_CLIENT_ID"],
                "client_secret": env["GOOGLE_CLIENT_SECRET"],
                "refresh_token": env["YOUTUBE_REFRESH_TOKEN"],
                "grant_type": "refresh_token",
            },
            timeout=30,
        )
        if not resp.ok:
            raise SocialApiError(f"Google OAuth token refresh failed ({resp.status_code}): {resp.text[:300]}")
        token = resp.json().get("access_token")
        if not token:
            raise SocialApiError("Google OAuth response missing access_token")
        return str(token)

    def _load_video_bytes(self, media_ref: str) -> bytes:
        if media_ref.startswith(("http://", "https://")):
            dl = requests.get(media_ref, timeout=self.timeout)
            dl.raise_for_status()
            return dl.content
        path = Path(media_ref)
        if not path.is_file():
            raise SocialApiError(f"Video file not found: {media_ref}")
        return path.read_bytes()

    def publish(self, req: PublishRequest) -> PublishResult:
        if not req.media_urls:
            raise SocialApiError(
                "YouTube Data API v3 requires a video file path or URL in media_urls[0] to publish."
            )

        token = self._access_token()
        video_bytes = self._load_video_bytes(req.media_urls[0])
        title = (req.title or req.caption.splitlines()[0] or "OmniSocial Video")[:100]
        tags = [t.lstrip("#") for t in req.hashtags if t.strip()][:15]
        privacy = str(req.metadata.get("privacy_status", "public"))
        category_id = str(req.metadata.get("category_id", "22"))
        made_for_kids = bool(req.metadata.get("made_for_kids", False))

        metadata_body: dict[str, Any] = {
            "snippet": {
                "title": title,
                "description": req.caption[:5000],
                "tags": tags,
                "categoryId": category_id,
            },
            "status": {
                "privacyStatus": privacy,
                "selfDeclaredMadeForKids": made_for_kids,
            },
        }

        # Step 1: Initiate resumable upload session.
        init_resp = requests.post(
            YOUTUBE_UPLOAD_URL,
            params={"uploadType": "resumable", "part": "snippet,status"},
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json; charset=UTF-8",
                "X-Upload-Content-Length": str(len(video_bytes)),
                "X-Upload-Content-Type": "video/*",
            },
            json=metadata_body,
            timeout=30,
        )
        if not init_resp.ok:
            raise SocialApiError(
                f"YouTube upload init failed ({init_resp.status_code}): {init_resp.text[:300]}"
            )
        upload_url = init_resp.headers.get("Location")
        if not upload_url:
            raise SocialApiError("YouTube resumable upload response missing Location header")

        # Step 2: Upload video bytes.
        upload_resp = requests.put(
            upload_url,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "video/*",
                "Content-Length": str(len(video_bytes)),
            },
            data=video_bytes,
            timeout=self.timeout,
        )
        if not upload_resp.ok:
            raise SocialApiError(
                f"YouTube video upload failed ({upload_resp.status_code}): {upload_resp.text[:300]}"
            )

        data = upload_resp.json()
        video_id = str(data.get("id", ""))
        if not video_id:
            raise SocialApiError("YouTube upload response missing video id")
        return PublishResult(
            platform=self.platform,
            external_post_id=video_id,
            external_url=f"https://www.youtube.com/watch?v={video_id}",
            raw=data,
        )

    def delete(self, external_post_id: str) -> dict[str, Any]:
        token = self._access_token()
        resp = requests.delete(
            YOUTUBE_VIDEOS_URL,
            params={"id": external_post_id},
            headers={"Authorization": f"Bearer {token}"},
            timeout=30,
        )
        if not resp.ok:
            raise SocialApiError(
                f"YouTube delete video failed ({resp.status_code}): {resp.text[:300]}"
            )
        return {"ok": True, "platform": self.platform, "deleted": True, "id": external_post_id}

    def update_account(self, changes: dict[str, Any]) -> dict[str, Any]:
        raise SocialApiError(
            "YouTube channel branding updates require explicit review in YouTube Studio "
            f"(requested fields: {sorted(changes)})"
        )
