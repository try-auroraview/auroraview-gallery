"""Run the verified Gallery archive and check its native IPC startup."""

from __future__ import annotations

import json
import os
import re
import shutil
import signal
import subprocess
import tarfile
import time
import zipfile
from contextlib import contextmanager, suppress
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts import package_gallery as gallery


@dataclass
class Startup:
    """Correlate the frontend's sample request with the packed backend's reply."""

    handlers: int = 0
    request_id: str = ""
    samples: int = 0
    pong: bool = False

    def observe(self, line: str) -> None:
        line = re.sub(r"\x1b\[[0-9;]*m", "", line)
        for error in (
            "Fatal Python error",
            "ModuleNotFoundError",
            "ImportError:",
            "Python ready signal timeout",
            "Python backend ready timeout",
            "PythonCrash: Error page",
            "pong timeout",
            "Python process exited",
        ):
            if error in line:
                raise RuntimeError(error)
        ready = re.search(r"Python backend ready with (\d+) handlers", line)
        if ready:
            self.handlers = int(ready[1])
            if not self.handlers:
                raise RuntimeError("No backend handlers registered")
        if not self.handlers:
            return
        request = re.search(r"API call: api\.get_samples \(id: ([^)]+)\)", line)
        if request:
            self.request_id = request[1]
        _, marker, payload = line.partition("Python response: ")
        if not marker:
            return
        message = json.loads(payload)
        if not isinstance(message, dict):
            return
        result = message.get("result")
        if self.request_id and message.get("id") == self.request_id:
            if message.get("ok") is not True or not isinstance(result, list) or not result:
                raise RuntimeError("Gallery failed to return samples")
            self.samples = len(result)
        elif self.samples and str(message.get("id", "")).startswith("__av_ping_"):
            self.pong = (
                message.get("ok") is True
                and isinstance(result, dict)
                and result.get("status") == "pong"
            )


def unpack(output: Path, target: str, folder: Path) -> Path:
    gallery.verify_package(output, target)
    if target == "windows-x64":
        executable = folder / "auroraview-gallery.exe"
        with zipfile.ZipFile(output / gallery.gallery_archive(target)) as archive:
            with archive.open(executable.name) as src, executable.open("xb") as dest:
                shutil.copyfileobj(src, dest)
        return executable
    executable = folder / "auroraview-gallery"
    with tarfile.open(output / gallery.gallery_archive(target), "r:gz") as archive:
        member = archive.getmember(executable.name)
        if not member.isfile() or not member.mode & 0o100:
            raise RuntimeError("Gallery archive lacks an executable file")
        with archive.extractfile(member) as src, executable.open("xb") as dest:
            shutil.copyfileobj(src, dest)
        executable.chmod(member.mode & 0o777)
    return executable


def stop_group(process: subprocess.Popen) -> None:
    if os.name == "nt":
        # The native process owns the Python stdin pipe. Terminating this
        # exact handle closes the pipe and the packed API server exits on EOF.
        if process.poll() is None:
            process.terminate()
        process.wait(timeout=10)
        return
    # The Python backend and WebKit helpers may outlive a failed parent.
    with suppress(ProcessLookupError):
        os.killpg(process.pid, signal.SIGTERM)
    with suppress(subprocess.TimeoutExpired):
        process.wait(timeout=5)
    with suppress(ProcessLookupError):
        os.killpg(process.pid, signal.SIGKILL)
    process.wait(timeout=5)


@contextmanager
def smoke_directory():
    """Wait for Windows helpers to release inherited output and WebView2 files."""
    folder = TemporaryDirectory(prefix="gallery-smoke-")
    try:
        yield Path(folder.name)
    finally:
        deadline = time.monotonic() + 20
        while True:
            try:
                folder.cleanup()
                break
            except OSError as exc:
                if (
                    getattr(exc, "winerror", None) not in (5, 32, 145)
                    or time.monotonic() >= deadline
                ):
                    raise
                time.sleep(0.25)


def launch(executable: Path, startup: Startup, timeout: float = 120) -> None:
    # Read only complete records from this invocation. Raw IPC can contain
    # private data, so keep it inside the temporary directory.
    log = executable.parent / "startup.log"
    env = {**os.environ, "RUST_LOG": "debug", "AURORAVIEW_GALLERY_RUST_TELEMETRY_DISABLED": "1"}
    if os.name == "nt":
        env["WEBVIEW2_USER_DATA_FOLDER"] = str(executable.parent / "webview-profile")
    with log.open("wb") as writer, log.open("rb") as reader:
        process = subprocess.Popen(
            [str(executable)],
            cwd=executable.parent,
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=writer,
            stderr=writer,
            start_new_session=os.name != "nt",
        )
        try:
            deadline = time.monotonic() + timeout
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError(f"Gallery exited during startup ({process.returncode})")
                offset = reader.tell()
                line = reader.readline()
                if not line.endswith(b"\n"):
                    reader.seek(offset)
                    time.sleep(0.1)
                    continue
                startup.observe(line.decode("utf-8", errors="replace"))
                if startup.pong and process.poll() is None:
                    return
            raise TimeoutError("Timed out waiting for Gallery startup")
        finally:
            stop_group(process)


def main() -> None:
    target = gallery.host_target()
    startup = Startup()
    started = time.monotonic()
    report = {"target": target, "passed": False}
    try:
        with smoke_directory() as temp:
            executable = unpack(gallery.OUTPUT, target, temp)
            report["sha256"] = gallery.sha256(executable)
            launch(executable, startup)
        report["passed"] = True
    finally:
        report.update(
            handlers=startup.handlers,
            samples=startup.samples,
            pong=startup.pong,
            seconds=round(time.monotonic() - started, 2),
        )
        summary = json.dumps(report, sort_keys=True)
        print(summary)
        (gallery.OUTPUT / "smoke.json").write_text(summary + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
