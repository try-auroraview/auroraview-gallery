"""Exercise the native startup protocol without a GUI or network."""

import hashlib
import io
import json
import subprocess
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from scripts import package_gallery as gallery
from scripts import smoke_packed as smoke

READY = "INFO Python backend ready with 4 handlers in 1ms"
SAMPLES = "DEBUG [Rust] API call: api.get_samples (id: av_call_1)"
PONG = 'DEBUG Python response: {"id":"__av_ping_3","ok":true,"result":{"status":"pong"}}'
REPLY = 'DEBUG Python response: {"id":"av_call_1","ok":true,"result":[{"id":"sample"}]}'


class StartupTests(unittest.TestCase):
    def test_transient_windows_sharing_violation_does_not_hide_startup_failure(self):
        locked = PermissionError("file still in use")
        locked.winerror = 32
        with patch.object(smoke, "TemporaryDirectory") as folder, patch.object(smoke.time, "sleep"):
            folder.return_value.name = "isolated"
            cleanup = folder.return_value.cleanup
            cleanup.side_effect = [locked, None]
            with self.assertRaisesRegex(RuntimeError, "startup failed"), smoke.smoke_directory():
                raise RuntimeError("startup failed")
            self.assertEqual(cleanup.call_count, 2)

    def test_persistent_directory_lock_is_reported(self):
        locked = PermissionError("file still in use")
        locked.winerror = 32
        with (
            patch.object(smoke, "TemporaryDirectory") as folder,
            patch.object(smoke.time, "monotonic", side_effect=[0, 21]),
        ):
            folder.return_value.name = "isolated"
            folder.return_value.cleanup.side_effect = locked
            with self.assertRaises(PermissionError), smoke.smoke_directory():
                pass

    def test_requires_correlated_response_and_later_heartbeat(self):
        state = smoke.Startup()
        for line in (SAMPLES, REPLY, READY, PONG, SAMPLES, REPLY.replace("av_call_1", "other")):
            state.observe(line)
        self.assertEqual(state.samples, 0)
        state.observe(REPLY)
        self.assertEqual(state.samples, 1)
        self.assertFalse(state.pong)
        state.observe(PONG.replace("pong", "error"))
        self.assertFalse(state.pong)
        state.observe("\x1b[32m" + PONG + "\x1b[0m")
        self.assertTrue(state.pong)

    def test_rejects_incomplete_startup(self):
        for failure in (
            "ERROR [Rust] Python backend ready timeout after 30s, showing error page",
            "INFO [Rust] PythonCrash: Error page displayed successfully",
            READY.replace("4 handlers", "0 handlers"),
            "ERROR Python ready signal timeout",
            "Fatal Python error: init_fs_encoding",
            "WARN Ping thread: pong timeout, exiting",
            REPLY.replace("true", "false"),
            REPLY.replace('[{"id":"sample"}]', "[]"),
        ):
            with self.subTest(failure=failure):
                state = smoke.Startup()
                state.observe(READY)
                state.observe(SAMPLES)
                with self.assertRaises(RuntimeError):
                    state.observe(failure)

    def test_early_exit_and_timeout_cleanup(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "auroraview-gallery"
            with (
                patch.object(subprocess, "Popen") as spawn,
                patch.object(smoke, "stop_group") as stop,
            ):
                spawn.return_value.poll.return_value = 0
                with self.assertRaisesRegex(RuntimeError, "exited"):
                    smoke.launch(path, smoke.Startup())
                stop.assert_called_once_with(spawn.return_value)
                stop.reset_mock()
                spawn.return_value.poll.return_value = None
                with self.assertRaises(TimeoutError):
                    smoke.launch(path, smoke.Startup(), timeout=0)
                stop.assert_called_once_with(spawn.return_value)
                self.assertEqual(spawn.call_args.kwargs["env"]["RUST_LOG"], "debug")

    def test_windows_runs_only_the_verified_zip_contents(self):
        target = "windows-x64"
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            archive = root / gallery.gallery_archive(target)
            name = "auroraview-gallery.exe"
            dest = root / "fresh"
            dest.mkdir()
            (root / name).write_bytes(b"unverified build")
            with zipfile.ZipFile(archive, "w") as bundle:
                bundle.writestr(name, b"verified")
            receipt = {
                **gallery.locked_inputs(target),
                "archive": {"file": archive.name, "sha256": gallery.sha256(archive)},
                "executable": {"file": name, "sha256": hashlib.sha256(b"verified").hexdigest()},
            }
            path = root / "receipt.json"
            path.write_text(json.dumps(receipt))
            exe = smoke.unpack(root, target, dest)
            self.assertEqual(exe.read_bytes(), b"verified")
            receipt["archive"]["sha256"] = "0" * 64
            path.write_text(json.dumps(receipt))
            with self.assertRaisesRegex(SystemExit, "archive"):
                smoke.unpack(root, target, dest)
            self.assertEqual(exe.read_bytes(), b"verified")

    def test_smoke_extracts_only_verified_executable_with_execute_bit(self):
        target = "linux-x64"
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            archive = root / gallery.gallery_archive(target)
            exe = root / "auroraview-gallery"
            exe.write_bytes(b"unpacked build output")
            dest = root / "fresh"
            dest.mkdir()
            content = b"archived bytes"
            for mode in (0o644, 0o755):
                with tarfile.open(archive, "w:gz") as bundle:
                    entry = tarfile.TarInfo(exe.name)
                    entry.mode = mode
                    entry.size = len(content)
                    bundle.addfile(entry, io.BytesIO(content))
                receipt = {
                    **gallery.locked_inputs(target),
                    "archive": {"file": archive.name, "sha256": gallery.sha256(archive)},
                    "executable": {"file": exe.name, "sha256": gallery.sha256(exe)},
                }
                path = root / "receipt.json"
                path.write_text(json.dumps(receipt), encoding="utf-8")
                with self.assertRaises(SystemExit):
                    smoke.unpack(root, target, dest)
                receipt["executable"]["sha256"] = hashlib.sha256(content).hexdigest()
                path.write_text(json.dumps(receipt), encoding="utf-8")
                if mode == 0o644:
                    with self.assertRaises(RuntimeError):
                        smoke.unpack(root, target, dest)
                else:
                    self.assertEqual(smoke.unpack(root, target, dest).read_bytes(), content)
