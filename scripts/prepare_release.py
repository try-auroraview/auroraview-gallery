"""Collect one verified archive and receipt per supported Gallery target."""

import json
import os
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts import package_gallery as gallery


def prepare(tag: str, inputs: Path, output: Path) -> None:
    version = json.loads((gallery.ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    if tag != f"gallery-v{version}":
        raise ValueError("The Gallery tag must match package.json")
    if output.exists():
        raise FileExistsError("A fresh release output directory is required")
    with TemporaryDirectory(dir=output.parent) as tmp:
        stage = Path(tmp) / "verified"
        stage.mkdir()
        for target in gallery.CORE["cli"]:
            name = gallery.archive_name(version, target)
            triple = (
                name.removeprefix(f"auroraview-gallery-{version}-")
                .removesuffix(".tar.gz")
                .removesuffix(".zip")
            )
            archive = inputs / f"gallery-package-{triple}" / name
            receipt = inputs / f"gallery-receipt-{triple}" / "receipt.json"
            shutil.copyfile(archive, stage / name)
            shutil.copyfile(receipt, stage / "receipt.json")
            gallery.verify_package(stage, target)
            (stage / "receipt.json").rename(stage / f"{name}.receipt.json")
        sums = [f"{gallery.sha256(file)}  {file.name}\n" for file in sorted(stage.iterdir())]
        (stage / "SHA256SUMS").write_text("".join(sums), encoding="utf-8", newline="\n")
        stage.rename(output)


if __name__ == "__main__":
    prepare(
        os.environ["GITHUB_REF_NAME"],
        gallery.ROOT / "release-inputs",
        gallery.ROOT / "release-output",
    )
