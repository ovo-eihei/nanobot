from dataclasses import dataclass

# Uploads stream straight to disk, so a big attachment costs disk rather than
# gateway memory, and the read path already degrades anything outside the media
# set to ``application/octet-stream`` with ``X-Content-Type-Options: nosniff``.
# This fork is sized for its owner, so type is unrestricted and the byte budget
# is what actually protects the box.
@dataclass(frozen=True)
class AttachmentIngressLimits:
    max_count: int = 4
    max_file_bytes: int = 1024 ** 3
    max_total_bytes: int = 1024 ** 3


def is_visual_mime(mime: str) -> bool:
    """Images and video get inline rendering; everything else stays a download."""
    return mime.startswith(("image/", "video/"))


# A stalled upload must still be released, but a slow link needs room: the total
# budget for one file is derived from its declared size at upload time.
UPLOAD_TIMEOUT_SECONDS = 300.0
UPLOAD_IDLE_TIMEOUT_SECONDS = 30.0
MIN_UPLOAD_BYTES_PER_SECOND = 1 << 20
UPLOAD_REQUEST_TIMEOUT_SECONDS = 315.0


def upload_deadline_seconds(size: int) -> float:
    """Total time one upload may take: a floor for small files, size-derived beyond it."""
    return max(UPLOAD_TIMEOUT_SECONDS, size / MIN_UPLOAD_BYTES_PER_SECOND)


def _human_limit(limit: int) -> str:
    if limit >= 1024 ** 3:
        return f"{limit / (1024 ** 3):g} GiB"
    if limit >= 1024 ** 2:
        return f"{limit / (1024 ** 2):g} MiB"
    return f"{limit:,} bytes"


def validate_attachment_batch(
    mimes: list[str], *, limits: AttachmentIngressLimits,
) -> None:
    """Apply the shared count limit. Type is not judged here.

    One video keeps its historical extra slot: the reader sees it inline rather
    than as a chip, so it never competes with document slots.
    """
    videos = sum(mime.startswith("video/") for mime in mimes)
    if videos > 1 or len(mimes) > limits.max_count + (1 if videos else 0):
        raise ValueError("Too many attachments")


def validate_upload_size(mime: str, size: int, *, limits: AttachmentIngressLimits) -> None:
    # ``mime`` is accepted for call-site compatibility; no type is refused.
    del mime
    if isinstance(size, bool) or size <= 0:
        raise ValueError("Empty files cannot be uploaded")
    if size > limits.max_file_bytes:
        raise ValueError(
            f"Attachment exceeds the {_human_limit(limits.max_file_bytes)} "
            f"upload limit ({size:,} bytes)",
        )


def validate_upload_batch(
    items: list[tuple[str, int]], *, limits: AttachmentIngressLimits,
) -> None:
    """Upload ownership alone incurs per-file and cumulative byte limits."""
    validate_attachment_batch([mime for mime, _ in items], limits=limits)
    for mime, size in items:
        validate_upload_size(mime, size, limits=limits)
    total = sum(size for _, size in items)
    if total > limits.max_total_bytes:
        raise ValueError(
            f"Uploaded attachments exceed the total upload limit "
            f"({total:,} bytes; maximum {limits.max_total_bytes:,} bytes)",
        )
