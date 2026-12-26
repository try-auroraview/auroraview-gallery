"""Load the verified offline provider bundle only when the AI panel needs it."""

from __future__ import annotations

import hashlib
import sys
import threading
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import BadZipFile, ZipFile

_lock = threading.Lock()
_active = False


def materialize(archive: Path, expected: str) -> Path:
    """Publish a complete, content-addressed directory beside the extracted resource."""
    with archive.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest != expected:
            raise ImportError("Invalid offline provider bundle")
        destination = archive.parent / digest
        if destination.is_symlink():
            raise ImportError("Unexpected provider cache link")
        if not destination.exists():
            stream.seek(0)
            with TemporaryDirectory(dir=archive.parent) as temporary, ZipFile(stream) as bundle:
                staged = Path(temporary) / "packages"
                for item in bundle.infolist():
                    path = Path(item.filename)
                    if path.anchor or ".." in path.parts or "\\" in item.filename:
                        raise ImportError("Unexpected provider bundle path")
                bundle.extractall(staged)
                try:
                    staged.rename(destination)
                except OSError:
                    # A concurrent Gallery instance may have published the same bundle.
                    if not destination.is_dir() or destination.is_symlink():
                        raise
    if not (destination / "auroraview_ai/__init__.py").is_file():
        raise ImportError("Incomplete offline provider bundle")
    return destination


def activate() -> None:
    """Development environments supply their own optional provider package."""
    global _active
    with _lock:
        if _active:
            return
        try:
            from ._provider_manifest import SHA256
        except ModuleNotFoundError as exc:
            if exc.name == __package__ + "._provider_manifest":
                return
            raise
        archive = Path(__file__).resolve().parents[1] / "resources/providers/runtime.zip"
        try:
            packages = materialize(archive, SHA256)
        except (OSError, BadZipFile) as exc:
            raise ImportError("Cannot prepare offline providers") from exc
        sys.path.append(str(packages))
        _active = True
