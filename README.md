# AuroraView Gallery

Interactive showcase of [AuroraView](https://github.com/try-auroraview/auroraview)
features, examples and components.

![AuroraView Gallery](gallery_screenshot.png)

Gallery is a full AuroraView application: a Python host (`main.py` plus the
`backend/` package) driving a React + Vite frontend (`src/`). It is the app the
team uses to demo and exercise the framework, and it lives in its own
repository so it can iterate independently of framework releases.

## Layout

| Path | What it is |
| --- | --- |
| `main.py` | Entry point. Boots the WebView, registers backend APIs. |
| `backend/` | Python host: process management, child windows, browser features, telemetry, dependency checks. |
| `src/` | React + Vite frontend. |
| `examples/` | AuroraView samples shown in the gallery. Vendored — see below. |
| `assets/icons/` | App icons used when packing. |
| `auroraview.pack.toml` | Packaging config for the standalone executable. |

## Quick start

```bash
# Python host (3.11 recommended, matches auroraview.pack.toml)
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Frontend
npm ci
npm run build          # produces dist/, which the host loads

# Run
python main.py
```

For frontend iteration with hot reload, run `npm run dev` in one shell and
`python main.py` in another; the host loads `dist/` and Vite serves the dev
server independently.

## Development and packaged dependencies

The development host uses the PyPI wheel in `requirements.txt`. CI checks its
imports on Windows with AI absent. To develop the AI panel locally, set
`AURORAVIEW_AI_SRC` to `packages/auroraview-ai/src` in an
[auroraview-ai](https://github.com/try-auroraview/auroraview-ai) checkout and
install its dependencies. The sample browser and the AI panel both import `@auroraview/sdk/react`.
Use the exact npm release and integrity in `package-lock.json`. Run `vx just test-sdk` to
exercise both hooks against the installed client, including stream cleanup.
The host supplies the native bridge and controls authorization. UI packages
should receive a typed client and never gain a general-purpose command proxy.

The packaged host uses the CLI and Python wheel from the same Core release
and builds AI from a pinned source archive. See [Standalone packaging](#standalone-packaging).

## The vendored `examples/` directory

`examples/` is a copy of the samples from `try-auroraview/auroraview`, so a fresh
clone works with no setup. To develop against the upstream samples instead, point
the host at a live checkout — no code change needed:

```bash
export AURORAVIEW_EXAMPLES_DIR=/path/to/auroraview/examples
python main.py
```

Refresh the vendored copy from upstream with:

```bash
python scripts/sync_examples.py /path/to/auroraview
```

The script reports what changed and records the upstream commit it synced from.

## Standalone packaging

Run these commands in this repository with vx. The build tools use Python
3.11.15. A cold build needs network access for the tools and dependencies.

```bash
vx just check-pack
vx just install
vx just build
vx just pack
vx just verify-pack
```

`check-pack` runs offline contract tests with the build interpreter. It needs
no frontend build, Core checkout, AI checkout or release binaries.
`pack` consumes the current `dist/`. It checks SHA-256 for the CLI, wheel
and AI source in `upstream.toml`, including cached files in `.gallery-build/`.
The AI build uses `requirements-ai-build.txt`. The staged Python install uses
`requirements-pack.txt` and both local wheels with hash checking and binary-only
installation. To refresh a lock, use its matching input file. For example,
run `vx uv pip compile requirements-pack.in -o requirements-pack.txt --python-version 3.11 --universal --generate-hashes --no-header --no-annotate`.

The CLI inspects the packed backend, native module, AI, runtime and sample files
without launching Gallery. Archives in `pack-output/` use Gallery's version and
the Core target triple. Windows CI stores the ZIP and `receipt.json` separately.
Put both in `pack-output/` on the same platform and run `vx just verify-pack`
offline to compare the receipt with the checked-out locks and the hashes of
the archive and sole executable. The receipt is unsigned.

CI builds and verifies archives on Windows x64, Linux x64 and both macOS architectures.
On all four platforms, `vx just smoke-packed` runs the executable from the
verified archive in a temporary directory. Linux CI uses Xvfb and a private
D-Bus session. The test checks registration, a nonempty response to the sample
request with the matching request ID, and a subsequent heartbeat. The report
in `pack-output/smoke.json` contains no raw IPC data. Rendering needs a separate
interactive check.

The startup path contains the native host, packaging, PyYAML and HTTPX with
their locked dependencies. The packer tests the full AI environment in an
isolated interpreter and stores it in a single offline resource. Opening the
AI panel verifies its SHA-256 and extracts it once into the app cache. No
download or system Python installation is needed. The sample browser works
without model credentials.

On Intel macOS, the packer builds the missing cryptography wheel using the
source archive in `upstream.toml`, the same source hash as the runtime lock,
the build constraints in `requirements-intel-build.txt` and static OpenSSL.
Only the resulting hashed wheel enters the binary-only runtime installation.

## Release ownership

Gallery owns its packages. The matching CLI and host wheels come from the
latest complete Core asset set in `upstream.toml`. Update those files and
`requirements.txt` together. Keep the Web SDK independent of Core versioning.
A maintainer-created `gallery-vX.Y.Z` tag matching the Gallery manifest runs
all package checks. Only a complete set of four verified archives can produce
a draft with per-platform receipts and `SHA256SUMS`. Publishing the draft
remains a separate maintainer decision.

## Known debt

Gallery was never linted in CI while it lived in the framework monorepo, and the
extraction carried 16 pre-existing lint errors with it.

Four were unused-variable errors that were intentional — the bindings are
underscore-prefixed and kept for signature symmetry — so `eslint.config.js` now
honours that convention. The remaining twelve (`any` types, a `react-refresh`
export, and two `react-hooks/set-state-in-effect` findings) are downgraded to
warnings so they stay visible without blocking CI.

They are real and should be paid down; none was introduced by the extraction.
Run `npm run lint` to see the current list.

## Development

```bash
just install   # npm ci
just build     # build the frontend
just lint      # eslint
just check     # build + lint + python checks
```

Commits follow Conventional Commits.

## License

[MIT](LICENSE)
