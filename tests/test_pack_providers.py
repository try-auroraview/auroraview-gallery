"""The optional AI runtime is available offline and stays out of normal startup."""

import importlib.util
import tempfile
import unittest
import zipfile
from pathlib import Path

from scripts import package_gallery as gallery

spec = importlib.util.spec_from_file_location("ai_runtime", gallery.ROOT / "backend/ai_runtime.py")
runtime = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runtime)


class OfflineProviders(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.archive = self.root / "providers/runtime.zip"
        self.packages = self.root / "site"
        for folder in (
            "auroraview",
            "auroraview_ai",
            "pydantic_ai",
            "openai",
            "anthropic",
            "google/genai",
        ):
            package = self.packages / folder
            package.mkdir(parents=True)
            (package / "__init__.py").write_text("# package")

    def test_startup_pins_keep_hashes_and_omit_providers(self):
        locked = gallery.PACK_LOCK.read_text(encoding="utf-8")
        core = "auroraview @ file:///core.whl --hash=sha256:" + "0" * 64
        result = gallery.startup_requirements(locked.rstrip() + "\n" + core)
        self.assertIn(core, result.splitlines())
        self.assertNotIn("pydantic-ai", result)
        self.assertNotIn("openai", result)
        self.assertIn("httpx==", result)
        for entry in result.splitlines():
            self.assertIn("--hash=sha256:", entry)
        with self.assertRaisesRegex(ValueError, "Missing startup"):
            gallery.startup_requirements(locked)

    def test_materialize_once_from_verified_bytes(self):
        (self.packages / "direct_url.json").write_text("file:///staging")
        digest = gallery.provider_archive(self.packages, self.archive)
        self.assertFalse((self.archive.parent / digest).exists())
        target = runtime.materialize(self.archive, digest)
        self.assertTrue((target / "auroraview_ai/__init__.py").is_file())
        self.assertFalse((target / "auroraview").exists())
        self.assertFalse((target / "direct_url.json").exists())
        self.assertEqual(runtime.materialize(self.archive, digest), target)
        self.archive.write_bytes(b"corrupt archive")
        with self.assertRaisesRegex(ImportError, "Invalid offline"):
            runtime.materialize(self.archive, digest)

    def test_unsafe_archive_path_never_reaches_the_cache(self):
        self.archive.parent.mkdir()
        with zipfile.ZipFile(self.archive, "w") as bundle:
            bundle.writestr("../other.py", "unexpected")
        digest = gallery.sha256(self.archive)
        with self.assertRaisesRegex(ImportError, "Unexpected provider"):
            runtime.materialize(self.archive, digest)
        self.assertFalse((self.archive.parent / digest).exists())
        self.assertFalse((self.archive.parent / "other.py").exists())
