"""Build Gallery using the locked release assets and independent AI source."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tarfile
import tomllib
import urllib.request
import zipfile
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / ".gallery-build"
OUTPUT = ROOT / "pack-output"
LOCK = tomllib.loads((ROOT / "upstream.toml").read_text(encoding="utf-8"))
CORE = LOCK["auroraview"]
PACK_MANIFEST = "auroraview.pack.toml"
REQUIREMENTS = "pack-requirements.txt"
PACK_LOCK = ROOT / "requirements-pack.txt"
AI_BUILD_LOCK = ROOT / "requirements-ai-build.txt"
INTEL_BUILD_LOCK = ROOT / "requirements-intel-build.txt"
# Locked dependency closure of packaging, PyYAML and HTTPX on Python 3.11.
# The CLI still resolves this subset with --require-hashes for every platform.
STARTUP_PACKAGES = frozenset(
    {
        "auroraview",
        "anyio",
        "certifi",
        "h11",
        "httpcore",
        "httpx",
        "idna",
        "packaging",
        "pyyaml",
        "typing-extensions",
    }
)


def sha256(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def run(*args, cwd=ROOT, env=None):
    subprocess.run(args, cwd=cwd, env=env, check=True)


def host_target() -> str:
    target = (
        platform.system(),
        platform.machine().lower().replace("amd64", "x86_64").replace("aarch64", "arm64"),
    )
    targets = {
        ("Windows", "x86_64"): "windows-x64",
        ("Linux", "x86_64"): "linux-x64",
        ("Darwin", "arm64"): "macos-arm64",
        ("Darwin", "x86_64"): "macos-x64",
    }
    if target not in targets:
        raise SystemExit(f"No locked AuroraView release assets for {target}")
    return targets[target]


def download(url: str, digest: str) -> Path:
    target = BUILD / url.rsplit("/", 1)[1]
    if target.is_file() and sha256(target) == digest:
        return target

    with NamedTemporaryFile(dir=BUILD, delete=False) as temp:
        path = Path(temp.name)
    try:
        with urllib.request.urlopen(url, timeout=60) as response, path.open("wb") as output:
            shutil.copyfileobj(response, output)
        if sha256(path) != digest:
            raise SystemExit(f"SHA-256 mismatch for {url}")
        path.replace(target)
    finally:
        path.unlink(missing_ok=True)
    return target


def release_asset(asset: dict[str, str]) -> Path:
    return download(f"{CORE['release']}/{asset['file']}", asset["sha256"])


def build_ai(stage: Path) -> Path:
    ai = LOCK["ai"]
    archive = download(ai["url"], ai["sha256"])
    with TemporaryDirectory(dir=BUILD, prefix="ai-") as temporary:
        source = Path(temporary)
        with tarfile.open(archive, "r:gz") as bundle:
            bundle.extractall(source, filter="data")
        run(
            "vx",
            "uv",
            "build",
            "--python",
            sys.executable,
            "--wheel",
            "--require-hashes",
            "--build-constraints",
            AI_BUILD_LOCK,
            "--out-dir",
            stage,
            source / ai["project"],
        )
    (wheel,) = stage.glob("auroraview_ai-*.whl")
    return wheel


def build_intel_wheel(stage: Path) -> Path:
    """Build the missing macOS x86_64 wheel from the locked source distribution."""
    spec = LOCK["macos_intel"]["cryptography"]
    archive = download(spec["url"], spec["sha256"])
    with TemporaryDirectory(dir=BUILD, prefix="intel-") as temporary:
        source = Path(temporary)
        with tarfile.open(archive, "r:gz") as bundle:
            bundle.extractall(source, filter="data")
        run(
            "vx",
            "uv",
            "build",
            "--python",
            sys.executable,
            "--wheel",
            "--require-hashes",
            "--build-constraints",
            INTEL_BUILD_LOCK,
            "--out-dir",
            stage,
            source / archive.name.removesuffix(".tar.gz"),
        )
    (wheel,) = stage.glob("cryptography-*-macosx_*_x86_64.whl")
    return wheel


def intel_requirements(locked: str, wheel: Path) -> str:
    spec = LOCK["macos_intel"]["cryptography"]
    name = spec["url"].rsplit("/", 1)[1].removesuffix(".tar.gz")
    version = name.removeprefix("cryptography-")
    if not wheel.name.startswith(name + "-") or not wheel.name.endswith("_x86_64.whl"):
        raise ValueError("Unexpected Intel cryptography wheel")
    lines = locked.replace("\\\n", "").splitlines()
    (entry,) = [line for line in lines if line.startswith("cryptography==")]
    if (
        not entry.startswith(f"cryptography=={version} ")
        or "--hash=sha256:" + spec["sha256"] not in entry.split()
    ):
        raise ValueError("Intel source differs from the dependency lock")
    lines[lines.index(entry)] = f"cryptography @ {wheel.as_uri()} --hash=sha256:{sha256(wheel)}"
    return "\n".join(lines)


def prepare_requirements(stage: Path, wheel: Path, ai: Path, intel: Path | None = None) -> Path:
    requirements = stage / REQUIREMENTS
    locked = PACK_LOCK.read_text(encoding="utf-8")
    if intel is not None:
        locked = intel_requirements(locked, intel)
    requirements.write_text(
        f"{locked.rstrip()}\n"
        f"auroraview @ {wheel.as_uri()} --hash=sha256:{sha256(wheel)}\n"
        f"auroraview-ai @ {ai.as_uri()} --hash=sha256:{sha256(ai)}\n",
        encoding="utf-8",
    )
    return requirements


def startup_requirements(locked: str) -> str:
    """Retain the complete pins and hashes for dependencies needed at launch."""
    entries = {}
    for line in locked.replace("\\\n", "").splitlines():
        name = re.split(r"[= ]", line, maxsplit=1)[0]
        if name in STARTUP_PACKAGES:
            if name in entries or "--hash=sha256:" not in line:
                raise ValueError(f"Invalid startup pin for {name}")
            entries[name] = line
    if missing := STARTUP_PACKAGES - entries.keys():
        raise ValueError(f"Missing startup pins: {sorted(missing)}")
    return "\n".join(entries.values()) + "\n"


def provider_archive(packages: Path, archive: Path) -> str:
    """Pack installed providers once instead of extracting thousands of files on launch."""
    archive.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as bundle:
        for path in sorted(packages.rglob("*")):
            if not path.is_file():
                continue
            relative = path.relative_to(packages)
            top = relative.parts[0]
            if top in {"bin", "Scripts", "auroraview"} or top.startswith("auroraview-"):
                continue
            if "__pycache__" in relative.parts or path.name == "direct_url.json":
                continue
            bundle.write(path, relative.as_posix())
    with zipfile.ZipFile(archive) as bundle:
        for name in ("auroraview_ai", "pydantic_ai", "openai", "anthropic", "google/genai"):
            bundle.getinfo(f"{name}/__init__.py")
        if bundle.testzip():
            raise ValueError("Corrupt provider bundle")
    return sha256(archive)


def stage_providers(stage: Path) -> str:
    """Resolve the full offline environment, then leave only startup dependencies in the CLI."""
    requirements = stage / REQUIREMENTS
    startup = startup_requirements(requirements.read_text(encoding="utf-8"))
    with TemporaryDirectory(dir=BUILD, prefix="providers-") as temporary:
        packages = Path(temporary) / "site"
        run(
            "vx",
            "uv",
            "pip",
            "install",
            "--python",
            sys.executable,
            "--target",
            packages,
            "--link-mode",
            "copy",
            "--require-hashes",
            "--only-binary",
            ":all:",
            "-r",
            requirements,
        )
        archive = stage / "providers/runtime.zip"
        digest = provider_archive(packages, archive)
        # Test the actual archived providers without importing from a developer environment.
        probe = Path(temporary) / "probe"
        probe.mkdir()
        shutil.copyfile(archive, probe / archive.name)
        run(
            sys.executable,
            "-I",
            "-B",
            "-S",
            "-c",
            "import sys; from pathlib import Path; sys.path.insert(0,sys.argv[1]); "
            "from ai_runtime import materialize; "
            "sys.path.insert(0,str(materialize(Path(sys.argv[2]), sys.argv[3]))); "
            "import anthropic, openai, google.genai, auroraview_ai; "
            "assert auroraview_ai.AVAILABLE_MODELS",
            ROOT / "backend",
            probe / archive.name,
            digest,
        )
    (stage / "backend/_provider_manifest.py").write_text(f'SHA256 = "{digest}"\n', encoding="utf-8")
    requirements.write_text(startup, encoding="utf-8")
    return digest


def release_cli(archive: Path, stage: Path, executable: str) -> Path:
    path = stage / executable
    if archive.suffix == ".zip":
        with zipfile.ZipFile(archive) as bundle:
            (member,) = [item for item in bundle.namelist() if Path(item).name == executable]
            with bundle.open(member) as source, path.open("wb") as destination:
                shutil.copyfileobj(source, destination)
    else:
        with tarfile.open(archive, "r:gz") as bundle:
            (member,) = [item for item in bundle.getmembers() if Path(item.name).name == executable]
            if not member.isfile():
                raise SystemExit(f"{executable} is missing from {archive.name}")
            with bundle.extractfile(member) as source, path.open("wb") as destination:
                shutil.copyfileobj(source, destination)
        path.chmod(0o755)
    return path


def check_inspection(report: str, native: str) -> None:
    lines = {line.strip() for line in report.splitlines()}
    if not {'Entry Point: "main:run_gallery"', "Strategy: Standalone"} <= lines:
        raise SystemExit("Expected the standalone Gallery Python backend")
    # Only count complete asset entries, never paths in the configuration dump.
    files = set(re.findall(r"^  (.+?) \([\d.]+ (?:B|KB|MB)\)(?: \[MAIN\])?$", report, re.M))
    expected = {
        "index.html",
        "python/main.py",
        "python/backend/ai_api.py",
        "python/site-packages/auroraview/__init__.py",
        "python/site-packages/auroraview/core/packed.py",
        f"python/site-packages/auroraview/{native}",
        "python/backend/ai_runtime.py",
        "python/backend/_provider_manifest.py",
        "resources/providers/runtime.zip",
        "python_runtime.tar.gz",
        "resources/examples/backend_session.py",
    }
    missing = expected - files
    if missing:
        raise SystemExit(f"Packed Gallery is missing {sorted(missing)}")


def verify_overlay(cli: Path, executable: Path) -> None:
    report = subprocess.check_output([cli, "inspect", executable], encoding="utf-8")
    check_inspection(report, "_core.pyd" if executable.suffix == ".exe" else "_core.abi3.so")
    print(f"Verified packed frontend, host, AI, and Python runtime in {executable.name}")


def archive_name(version: str, target: str) -> str:
    # Preserve the Core release target triple, but use Gallery's own version.
    cli = CORE["cli"][target]["file"]
    core_version = CORE["release"].rsplit("-v", 1)[1]
    triple_and_suffix = cli.removeprefix(f"auroraview-cli-{core_version}-")
    return f"auroraview-gallery-{version}-{triple_and_suffix}"


def gallery_archive(target: str) -> str:
    manifest = tomllib.loads((ROOT / PACK_MANIFEST).read_text(encoding="utf-8"))
    return archive_name(manifest["package"]["version"], target)


def wheel_for(target: str) -> dict:
    return CORE["wheels"]["macos" if target.startswith("macos-") else target]


def sdk_input(manifest: dict, packages: dict) -> dict:
    name = "@auroraview/sdk"
    version = manifest["dependencies"][name]
    sdk = packages["node_modules/" + name]
    if (
        not re.fullmatch(r"\d+\.\d+\.\d+", version)
        or packages[""]["dependencies"][name] != version
        or sdk["version"] != version
        or sdk["resolved"] != f"https://registry.npmjs.org/{name}/-/sdk-{version}.tgz"
        or not re.fullmatch(r"sha512-[A-Za-z0-9+/]{86}==", sdk["integrity"])
    ):
        raise ValueError("Gallery requires one exact, integrity-locked Web SDK release")
    return {key: sdk[key] for key in ("version", "resolved", "integrity")}


def locked_inputs(target: str) -> dict:
    manifest = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    packages = json.loads((ROOT / "package-lock.json").read_text(encoding="utf-8"))["packages"]
    native = {}
    if target == "macos-x64":
        native = {
            "intel_source": LOCK["macos_intel"]["cryptography"],
            "intel_build_requirements_sha256": sha256(INTEL_BUILD_LOCK),
        }
    return {
        "target": target,
        "sdk": sdk_input(manifest, packages),
        **native,
        "auroraview_release": CORE["release"],
        "auroraview_wheel": wheel_for(target),
        "auroraview_cli": CORE["cli"][target],
        "ai_source": LOCK["ai"],
        "requirements_sha256": sha256(PACK_LOCK),
        "ai_build_requirements_sha256": sha256(AI_BUILD_LOCK),
    }


def pack(stage: Path, target: str, ai: Path) -> None:
    for directory in ("assets", "backend", "dist", "examples", "public"):
        shutil.copytree(
            ROOT / directory, stage / directory, ignore=shutil.ignore_patterns("__pycache__")
        )
    for filename in ("main.py", PACK_MANIFEST):
        shutil.copyfile(ROOT / filename, stage / filename)

    provider_sha256 = stage_providers(stage)
    cli_asset = release_asset(CORE["cli"][target])
    extension = ".exe" if target == "windows-x64" else ""
    cli = release_cli(cli_asset, stage, f"auroraview-cli{extension}")
    executable = f"auroraview-gallery{extension}"
    out = stage / "output"
    run(
        cli,
        "pack",
        "--config",
        PACK_MANIFEST,
        "--output-dir",
        out,
        cwd=stage,
        env={**os.environ, "UV_PYTHON": sys.executable},
    )
    verify_overlay(cli, out / executable)

    name = gallery_archive(target)
    suffix = ".zip" if extension else ".tar.gz"
    archive = shutil.make_archive(
        str(stage / name.removesuffix(suffix)),
        "zip" if extension else "gztar",
        out,
        executable,
    )
    artifact = Path(archive)
    receipt = {
        **locked_inputs(target),
        "ai_wheel": {"file": ai.name, "sha256": sha256(ai)},
        "provider_archive_sha256": provider_sha256,
        "executable": {"file": executable, "sha256": sha256(out / executable)},
        "archive": {"file": artifact.name, "sha256": sha256(artifact)},
    }
    OUTPUT.mkdir(exist_ok=True)
    artifact.replace(OUTPUT / artifact.name)
    (out / executable).replace(OUTPUT / executable)
    (OUTPUT / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(f"Package ready: {OUTPUT / artifact.name}")


def verify_package(output: Path, target: str) -> None:
    receipt = json.loads((output / "receipt.json").read_text(encoding="utf-8"))
    archive = output / gallery_archive(target)
    expected = {
        **locked_inputs(target),
        "archive": {"file": archive.name, "sha256": sha256(archive)},
    }
    for key, value in expected.items():
        if receipt.get(key) != value:
            raise SystemExit(f"Package receipt mismatch: {key}")

    executable = "auroraview-gallery.exe" if target == "windows-x64" else "auroraview-gallery"
    if archive.suffix == ".zip":
        with zipfile.ZipFile(archive) as bundle:
            if bundle.namelist() != [executable]:
                raise SystemExit("Unexpected Gallery ZIP contents")
            with bundle.open(executable) as source:
                digest = hashlib.file_digest(source, "sha256").hexdigest()
    else:
        with tarfile.open(archive, "r:gz") as bundle:
            if bundle.getnames() != [executable] or not bundle.getmember(executable).isfile():
                raise SystemExit("Unexpected Gallery tar contents")
            with bundle.extractfile(executable) as source:
                digest = hashlib.file_digest(source, "sha256").hexdigest()
    if receipt.get("executable") != {"file": executable, "sha256": digest}:
        raise SystemExit("Archived executable differs from the inspected executable")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true", help="verify local output offline")
    args = parser.parse_args()
    target = host_target()
    if args.verify:
        verify_package(OUTPUT, target)
        print(f"Verified release inputs and archive: {gallery_archive(target)}")
        return
    if not (ROOT / "dist/index.html").is_file():
        raise SystemExit("Gallery frontend is missing. Run vx just build first.")
    BUILD.mkdir(exist_ok=True)
    wheel = release_asset(wheel_for(target))
    with TemporaryDirectory(dir=BUILD, prefix="stage-") as temp:
        stage = Path(temp)
        ai = build_ai(stage)
        intel = build_intel_wheel(stage) if target == "macos-x64" else None
        prepare_requirements(stage, wheel, ai, intel)
        pack(stage, target, ai)


if __name__ == "__main__":
    main()
