from __future__ import annotations

import pytest

from nanobot.channels.websocket.attachment_policy import (
    AttachmentIngressLimits,
    upload_deadline_seconds,
    validate_attachment_batch,
    validate_upload_batch,
    validate_upload_size,
)
from nanobot.webui.ingress_policy import WebUIIngressPolicy


def test_unrestricted_types_are_accepted() -> None:
    limits = AttachmentIngressLimits()
    # A zip used to be refused outright; type is no longer a reason to reject.
    validate_attachment_batch(["application/zip"], limits=limits)
    validate_attachment_batch(
        ["application/zip", "application/gzip", "text/plain", "application/x-7z-compressed"],
        limits=limits,
    )


def test_gigabyte_budget_is_per_file_and_total() -> None:
    limits = AttachmentIngressLimits()
    assert limits.max_file_bytes == 1024 ** 3
    assert limits.max_total_bytes == 1024 ** 3
    validate_upload_size("application/zip", 1024 ** 3, limits=limits)
    with pytest.raises(ValueError):
        validate_upload_size("application/zip", 1024 ** 3 + 1, limits=limits)
    validate_upload_batch([("application/zip", 1024 ** 3)], limits=limits)
    with pytest.raises(ValueError):
        validate_upload_batch(
            [("application/zip", 1024 ** 3), ("text/plain", 1)], limits=limits,
        )


def test_slow_links_get_time_proportional_to_size() -> None:
    assert upload_deadline_seconds(1024) == pytest.approx(300.0)
    # 1 GiB at the 1 MiB/s floor needs ~1024 s, not the 300 s small-file budget.
    assert upload_deadline_seconds(1024 ** 3) == pytest.approx(1024.0)


def test_text_limit_counts_utf8_bytes() -> None:
    policy = WebUIIngressPolicy()

    assert policy.validate_text("x" * policy.message.max_text_bytes) is None
    assert policy.validate_text("你" * 22_000) == "text_too_large"


def test_bootstrap_keeps_transport_and_business_limits_separate() -> None:
    policy = WebUIIngressPolicy()

    payload = policy.bootstrap_limits(max_frame_bytes=1_048_576)

    assert payload["transport"] == {
        "max_frame_bytes": 1_048_576,
        "envelope_reserve_bytes": 65_536,
    }
    assert payload["message"] == {"max_text_bytes": 65_536}
    assert payload["attachments"] == {
        "max_count": 4,
        "max_file_bytes": 1024 ** 3,
        "max_total_bytes": 1024 ** 3,
    }
    assert policy.minimum_full_policy_frame_bytes() < 36 * 1024 * 1024
