"""Verify the complete release input set before preparing a draft."""

import json
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path

from scripts import package_gallery as gallery
from scripts.prepare_release import prepare


class ReleaseInputs(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.inputs = Path(root.name) / "inputs"
        self.output = Path(root.name) / "output"
        self.version = json.loads((gallery.ROOT / "package.json").read_text())["version"]
        self.tag = f"gallery-v{self.version}"
        for target in gallery.CORE["cli"]:
            name = gallery.gallery_archive(target)
            triple = name.split(f"-{self.version}-")[1].split(".")[0]
            archive = self.inputs / f"gallery-package-{triple}" / name
            receipt = self.inputs / f"gallery-receipt-{triple}" / "receipt.json"
            archive.parent.mkdir(parents=True)
            receipt.parent.mkdir(parents=True)
            binary = self.inputs / (
                "auroraview-gallery.exe" if target == "windows-x64" else "auroraview-gallery"
            )
            binary.write_bytes(target.encode())
            if archive.suffix == ".zip":
                with zipfile.ZipFile(archive, "w") as bundle:
                    bundle.write(binary, binary.name)
            else:
                with tarfile.open(archive, "w:gz") as bundle:
                    bundle.add(binary, binary.name)
            receipt.write_text(
                json.dumps(
                    {
                        **gallery.locked_inputs(target),
                        "executable": {"file": binary.name, "sha256": gallery.sha256(binary)},
                        "archive": {"file": name, "sha256": gallery.sha256(archive)},
                    }
                )
            )
        self.receipt = receipt

    def test_all_four_platforms_and_no_intermediate_files(self):
        prepare(self.tag, self.inputs, self.output)
        names = {gallery.gallery_archive(target) for target in gallery.CORE["cli"]}
        expected = names | {name + ".receipt.json" for name in names}
        self.assertEqual({file.name for file in self.output.iterdir()}, expected | {"SHA256SUMS"})
        sums = (self.output / "SHA256SUMS").read_text().splitlines()
        self.assertEqual(
            sums, [f"{gallery.sha256(self.output / name)}  {name}" for name in sorted(expected)]
        )

    def test_wrong_tag_or_unverified_target_leaves_no_release(self):
        with self.assertRaisesRegex(ValueError, "tag"):
            prepare("gallery-v0.0.0", self.inputs, self.output)
        self.receipt.write_text("{}")
        with self.assertRaisesRegex(SystemExit, "receipt"):
            prepare(self.tag, self.inputs, self.output)
        self.assertFalse(self.output.exists())
        self.receipt.unlink()
        with self.assertRaises(FileNotFoundError):
            prepare(self.tag, self.inputs, self.output)
        self.assertFalse(self.output.exists())
