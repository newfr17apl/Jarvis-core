"""OmniSocial AI platform adapters for the JARVIS Windows worker."""

from .dispatcher import social_delete_post, social_publish_post, social_update_account

__all__ = [
    "social_publish_post",
    "social_delete_post",
    "social_update_account",
]
