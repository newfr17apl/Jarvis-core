"""Base types and errors for OmniSocial platform worker adapters."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Protocol


class SocialAdapterError(Exception):
    """Base error raised when a social platform action cannot complete."""


class PlatformNotConnectedError(SocialAdapterError):
    """Raised when a platform adapter is a stub or not yet connected."""


class SocialConfigError(SocialAdapterError):
    """Raised when required platform API credentials are missing from env."""


class SocialApiError(SocialAdapterError):
    """Raised when an upstream social API returns an HTTP error."""


@dataclass(frozen=True)
class PublishRequest:
    platform: str
    caption: str
    title: str = ""
    hashtags: list[str] = field(default_factory=list)
    media_urls: list[str] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class PublishResult:
    platform: str
    external_post_id: str
    external_url: str | None = None
    raw: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "ok": True,
            "platform": self.platform,
            "external_post_id": self.external_post_id,
            "external_url": self.external_url,
            "raw": self.raw,
        }


class SocialAdapter(Protocol):
    platform: str

    def publish(self, req: PublishRequest) -> PublishResult: ...
    def delete(self, external_post_id: str) -> dict[str, Any]: ...
    def update_account(self, changes: dict[str, Any]) -> dict[str, Any]: ...
