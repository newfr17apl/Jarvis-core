"""Routes approved JARVIS social tasks to the matching platform adapter."""

from __future__ import annotations

from typing import Any

from .base import PublishRequest, SocialAdapter
from .stubs import FacebookAdapter, InstagramAdapter, SnapchatAdapter
from .x_adapter import XAdapter
from .youtube_adapter import YouTubeAdapter

ADAPTERS: dict[str, SocialAdapter] = {
    "x": XAdapter(),
    "youtube": YouTubeAdapter(),
    "instagram": InstagramAdapter(),
    "snapchat": SnapchatAdapter(),
    "facebook": FacebookAdapter(),
}


def _get_adapter(args: dict[str, Any]) -> SocialAdapter:
    platform = args.get("platform")
    if not isinstance(platform, str) or platform not in ADAPTERS:
        raise ValueError(f"unsupported social platform: {platform!r}")
    return ADAPTERS[platform]


def social_publish_post(args: dict[str, Any]) -> dict[str, Any]:
    adapter = _get_adapter(args)
    caption = args.get("caption")
    if not isinstance(caption, str) or not caption.strip():
        raise ValueError("social.publish_post requires a non-empty string caption")

    title = args.get("title") if isinstance(args.get("title"), str) else ""
    raw_tags = args.get("hashtags")
    hashtags = [t for t in raw_tags if isinstance(t, str)] if isinstance(raw_tags, list) else []
    raw_media = args.get("media_urls")
    media_urls = [u for u in raw_media if isinstance(u, str)] if isinstance(raw_media, list) else []
    metadata = args.get("metadata") if isinstance(args.get("metadata"), dict) else {}

    req = PublishRequest(
        platform=adapter.platform,
        caption=caption,
        title=title,
        hashtags=hashtags,
        media_urls=media_urls,
        metadata=metadata,
    )
    result = adapter.publish(req)
    return result.to_dict()


def social_delete_post(args: dict[str, Any]) -> dict[str, Any]:
    adapter = _get_adapter(args)
    external_id = args.get("external_post_id")
    if not isinstance(external_id, str) or not external_id.strip():
        raise ValueError("social.delete_post requires external_post_id")
    return adapter.delete(external_id.strip())


def social_update_account(args: dict[str, Any]) -> dict[str, Any]:
    adapter = _get_adapter(args)
    changes = args.get("changes")
    if not isinstance(changes, dict) or not changes:
        raise ValueError("social.update_account requires a non-empty changes object")
    return adapter.update_account(changes)
