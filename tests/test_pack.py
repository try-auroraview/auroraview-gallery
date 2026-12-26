"""Offline checks for the standalone pack inputs. No framework checkout or WebView."""

import io
import json
import re
import shutil
import tempfile
import tomllib
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import package_gallery as gallery


class PackInputs(unittest.TestCase):
    def test_sdk_pin_matches_the_packaged_client(self):
        manifest = json.loads((gallery.ROOT / "package.json").read_text())
        packages = json.loads((gallery.ROOT / "package-lock.json").read_text())["packages"]
        sdk = gallery.sdk_input(manifest, packages)
        self.assertEqual(sdk, gallery.locked_inputs("windows-x64")["sdk"])
        for spec in ("^" + sdk["version"], "file:../sdk", "0.0.1"):
            with self.subTest(spec=spec), self.assertRaisesRegex(ValueError, "Web SDK"):
                manifest["dependencies"]["@auroraview/sdk"] = spec
                gallery.sdk_input(manifest, packages)
        manifest["dependencies"]["@auroraview/sdk"] = sdk["version"]
        for field in ("resolved", "integrity", "version"):
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "Web SDK"):
                changed = dict(packages)
                changed["node_modules/@auroraview/sdk"] = {**sdk, field: "other"}
                gallery.sdk_input(manifest, changed)

    def test_intel_wheel_replaces_only_the_verified_source_pin(self):
        source = gallery.LOCK["macos_intel"]["cryptography"]
        locked = gallery.PACK_LOCK.read_text()
        name = source["url"].rsplit("/", 1)[1].removesuffix(".tar.gz")
        with tempfile.TemporaryDirectory(prefix="intel wheel ") as tmp:
            wheel = Path(tmp) / f"{name}-cp311-abi3-macosx_10_12_x86_64.whl"
            wheel.write_bytes(b"local wheel")
            converted = gallery.intel_requirements(locked, wheel)
            self.assertIn(
                f"cryptography @ {wheel.as_uri()} --hash=sha256:{gallery.sha256(wheel)}", converted
            )
            self.assertEqual(
                [line for line in converted.splitlines() if not line.startswith("cryptography ")],
                [
                    line
                    for line in locked.replace("\\\n", "").splitlines()
                    if not line.startswith("cryptography==")
                ],
            )
            with self.assertRaisesRegex(ValueError, "dependency lock"):
                gallery.intel_requirements(locked.replace(source["sha256"], "wrong"), wheel)
            with self.assertRaisesRegex(ValueError, "Intel cryptography"):
                gallery.intel_requirements(locked, Path("wrong-version.whl"))
        self.assertIn("intel_source", gallery.locked_inputs("macos-x64"))
        self.assertNotIn("intel_source", gallery.locked_inputs("macos-arm64"))

    def test_release_targets(self):
        core = gallery.LOCK["auroraview"]
        self.assertRegex(
            core["release"],
            r"^https://github\.com/try-auroraview/auroraview/releases/download/"
            r"auroraview-v\d+\.\d+\.\d+$",
        )
        version = core["release"].rsplit("-v", 1)[1]
        self.assertIn(
            "auroraview==" + version, (gallery.ROOT / "requirements.txt").read_text().splitlines()
        )
        targets = {
            "windows-x64": "x86_64-pc-windows-msvc.zip",
            "linux-x64": "x86_64-unknown-linux-gnu.tar.gz",
            "macos-x64": "x86_64-apple-darwin.tar.gz",
            "macos-arm64": "aarch64-apple-darwin.tar.gz",
        }
        self.assertEqual(core["cli"].keys(), targets.keys())
        for target, suffix in targets.items():
            with self.subTest(target=target):
                cli = core["cli"][target]
                self.assertEqual(cli["file"], f"auroraview-cli-{version}-{suffix}")
                self.assertRegex(cli["sha256"], r"^[0-9a-f]{64}$")
                self.assertEqual(
                    gallery.archive_name("1.2.3", target), f"auroraview-gallery-1.2.3-{suffix}"
                )

        wheels = {
            "windows-x64": "win_amd64",
            "linux-x64": "linux_x86_64",
            "macos": "macosx_10_12_universal2.macosx_10_12_x86_64.macosx_11_0_arm64",
        }
        self.assertEqual(core["wheels"].keys(), wheels.keys())
        for target, tag in wheels.items():
            with self.subTest(target=target):
                wheel = core["wheels"][target]
                self.assertEqual(wheel["file"], f"auroraview-{version}-cp38-abi3-{tag}.whl")
                self.assertRegex(wheel["sha256"], r"^[0-9a-f]{64}$")
        for target in targets:
            key = "macos" if target.startswith("macos-") else target
            self.assertEqual(gallery.wheel_for(target), core["wheels"][key])

    def test_ai_archive_selects_the_pinned_project(self):
        ai = gallery.LOCK["ai"]
        match = re.fullmatch(
            r"https://github\.com/try-auroraview/auroraview-ai/archive/([a-f0-9]{40})\.tar\.gz",
            ai["url"],
        )
        self.assertIsNotNone(match)
        self.assertEqual(ai["project"], f"auroraview-ai-{match[1]}/packages/auroraview-ai")
        self.assertRegex(ai["sha256"], r"^[a-f0-9]{64}$")

    def test_manifest_uses_only_staged_requirements(self):
        manifest = tomllib.loads((gallery.ROOT / gallery.PACK_MANIFEST).read_text(encoding="utf-8"))
        package = json.loads((gallery.ROOT / "package.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["package"]["version"], package["version"])
        self.assertEqual(manifest["backend"]["type"], "python")
        backend = manifest["backend"]["python"]
        self.assertEqual(backend["entry_point"], "main:run_gallery")
        self.assertEqual(backend["strategy"], "standalone")
        self.assertIn("PYTHONHOME", backend["isolation"]["clear_env"])
        self.assertTrue(backend["pip_via_vx_only"])
        self.assertEqual(backend["include_paths"], ["."])
        self.assertTrue(
            any(
                rule["source"] == "providers/*.zip"
                and rule["dest"] == "resources/providers"
                and not rule["preserve_structure"]
                for rule in manifest["hooks"]["collect"]
            )
        )
        self.assertIn(gallery.REQUIREMENTS, backend["exclude"])
        self.assertEqual(
            backend["packages"],
            ["--require-hashes", "--only-binary", ":all:", "-r", gallery.REQUIREMENTS],
        )

    def test_all_dependencies_have_hashes(self):
        for lock in (gallery.AI_BUILD_LOCK, gallery.INTEL_BUILD_LOCK, gallery.PACK_LOCK):
            lines = lock.read_text(encoding="utf-8").replace("\\\n", "").splitlines()
            self.assertTrue(lines)
            for line in lines:
                with self.subTest(package=line.split()[0]):
                    self.assertRegex(
                        line, r"^[\w.-]+==[\w.+-]+(?: ; [^-]+)?(?:\s+--hash=sha256:[a-f0-9]{64})+$"
                    )

    def test_staged_wheel_hashes_and_escaped_urls(self):
        with tempfile.TemporaryDirectory(prefix="gallery pack ") as temp:
            stage = Path(temp)
            core = stage / "auroraview.whl"
            ai = stage / "auroraview_ai.whl"
            core.write_bytes(b"core")
            ai.write_bytes(b"ai")
            staged = gallery.prepare_requirements(stage, core, ai).read_text(encoding="utf-8")
            self.assertEqual(
                staged,
                gallery.PACK_LOCK.read_text(encoding="utf-8").rstrip()
                + f"\nauroraview @ {core.as_uri()} --hash=sha256:{gallery.sha256(core)}"
                + f"\nauroraview-ai @ {ai.as_uri()} --hash=sha256:{gallery.sha256(ai)}\n",
            )

    def test_cache_and_download_are_both_verified(self):
        with tempfile.TemporaryDirectory() as temp, patch.object(gallery, "BUILD", Path(temp)):
            url = "https://example.invalid/cli.zip"
            cached = Path(temp) / "cli.zip"
            cached.write_bytes(b"original")
            digest = gallery.sha256(cached)
            with patch("urllib.request.urlopen", return_value=io.BytesIO(b"corrupt")) as request:
                self.assertEqual(gallery.download(url, digest), cached)
                request.assert_not_called()
                cached.write_bytes(b"stale")
                with self.assertRaisesRegex(SystemExit, "SHA-256 mismatch"):
                    gallery.download(url, digest)
                self.assertEqual(cached.read_bytes(), b"stale")
                self.assertEqual(list(Path(temp).iterdir()), [cached])


class PackOutput(unittest.TestCase):
    def test_inspection_requires_exact_backend_and_native_module(self):
        report = """  Entry Point: "main:run_gallery"
  Strategy: Standalone
  index.html (481 B) [MAIN]
  python/main.py (10.54 KB)
  python/backend/ai_api.py (14.98 KB)
  python/site-packages/auroraview/__init__.py (24.38 KB)
  python/site-packages/auroraview/core/packed.py (15.47 KB)
  python/site-packages/auroraview/_core.pyd (12.84 MB)
  python/backend/ai_runtime.py (2.8 KB)
  python/backend/_provider_manifest.py (76 B)
  resources/providers/runtime.zip (18.37 MB)
  python_runtime.tar.gz (46.37 MB)
  resources/examples/backend_session.py (2.17 KB)
"""
        gallery.check_inspection(report, "_core.pyd")
        for name in (
            "main:run_gallery",
            "Standalone",
            "_core.pyd",
            "python/main.py",
            "index.html",
            "_provider_manifest.py",
            "providers/runtime.zip",
        ):
            with self.subTest(name=name), self.assertRaises(SystemExit):
                gallery.check_inspection(report.replace(name, name + ".bak"), "_core.pyd")

    def test_receipt_matches_target_and_archive(self):
        for target in gallery.CORE["cli"]:
            with self.subTest(target=target), tempfile.TemporaryDirectory() as temp:
                output = Path(temp)
                windows = target == "windows-x64"
                exe = output / ("auroraview-gallery.exe" if windows else "auroraview-gallery")
                exe.write_bytes(b"inspected executable")
                archive = output / gallery.gallery_archive(target)
                archived = shutil.make_archive(
                    str(output / "package"), "zip" if windows else "gztar", output, exe.name
                )
                Path(archived).rename(archive)
                receipt = {
                    **gallery.locked_inputs(target),
                    "archive": {"file": archive.name, "sha256": gallery.sha256(archive)},
                    "executable": {"file": exe.name, "sha256": gallery.sha256(exe)},
                }
                path = output / "receipt.json"
                path.write_text(json.dumps(receipt), encoding="utf-8")
                gallery.verify_package(output, target)
                for key in ("sdk", "auroraview_cli", "auroraview_wheel", "ai_source", "executable"):
                    path.write_text(json.dumps({**receipt, key: {}}), encoding="utf-8")
                    with self.subTest(key=key), self.assertRaises(SystemExit):
                        gallery.verify_package(output, target)
                path.write_text(json.dumps(receipt), encoding="utf-8")
                archive.write_bytes(b"changed archive")
                with self.assertRaisesRegex(SystemExit, "mismatch: archive"):
                    gallery.verify_package(output, target)
