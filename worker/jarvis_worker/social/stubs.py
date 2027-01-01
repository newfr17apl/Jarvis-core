"""Placeholder stubs for platforms not yet connected (Instagram, Snapchat, Facebook)."""

from __future__ import annotations

from typing import Any

from .base import PlatformNotConnectedError, PublishRequest, PublishResult


class _NotConnectedStub:
    platform: str
    display_name: str
    required_setup: str

    def _fail(self, operation: str) -> None:
        raise PlatformNotConnectedError(
            f"{self.display_name} is not connected (cannot run {operation}). "
            f"Required setup: {self.required_setup}"
        )

    def publish(self, req: PublishRequest) -> PublishResult:
        self._fail("publish")
        raise AssertionError("unreachable")

    def delete(self, external_post_id: str) -> dict[str, Any]:
        self._fail("delete")
        raise AssertionError("unreachable")

    def update_account(self, changes: dict[str, Any]) -> dict[str, Any]:
        self._fail("update_account")
        raise AssertionError("unreachable")


class InstagramAdapter(_NotConnectedStub):
    platform = "instagram"
    display_name = "Instagram"
    required_setup = (
        "Meta Developer App with Instagram Graph API (instagram_content_publish, "
        "instagram_basic) linked to a Professional Instagram account."
    )


class SnapchatAdapter(_NotConnectedStub):
    platform = "snapchat"
    display_name = "Snapchat"
    required_setup = (
        "Snap Kit / Snapchat Public Profile API credentials and approved Creator OAuth app."
    )


class FacebookAdapter(_NotConnectedStub):
    platform = "facebook"
    display_name = "Facebook"
    required_setup = (
        "Meta Developer App with Facebook Pages API (pages_manage_posts, pages_read_engagement) "
        "and a Page Access Token."
    )
