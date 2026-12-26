set windows-shell := ["powershell.exe", "-NoLogo", "-Command"]

node := "vx node@22.23.5"
python := "vx python@3.11.15"

default:
    @just --list

install:
    {{node}} scripts/npm.mjs ci --ignore-scripts

dev:
    npm run dev -- --host 127.0.0.1

build: typecheck
    {{node}} node_modules/vite/bin/vite.js build

test-source:
    {{node}} node_modules/tsx/dist/cli.mjs --tsconfig tsconfig.app.json --test tests/source-preview.test.tsx

test-sdk:
    {{node}} node_modules/tsx/dist/cli.mjs --tsconfig tsconfig.app.json --test tests/shared-sdk.test.tsx

# Replay the production bundle against a deterministic IPC fixture.
test-interactions seed="271828" rounds="12": build
    {{node}} scripts/check_interactions.mjs --seed {{seed}} --rounds {{rounds}}

# Contract checks use only the build interpreter and tracked files.
check-pack:
    {{python}} -m unittest discover -s tests -p "test_pack*.py" -v

# CI may supply dist/ from the frontend job.
pack:
    {{python}} scripts/package_gallery.py

verify-pack:
    {{python}} scripts/package_gallery.py --verify

prepare-release:
    {{python}} -m scripts.prepare_release

smoke-packed:
    {{python}} -m scripts.smoke_packed

lint:
    {{node}} node_modules/eslint/bin/eslint.js .

typecheck:
    {{node}} node_modules/typescript/bin/tsc -b

test-host:
    vx uv run --no-project --python 3.11 --with-requirements requirements.txt --with pytest -m pytest -q tests/test_dependency_api.py tests/test_service.py tests/test_optional_ai.py

# Python host: lint + import smoke test against the published auroraview wheel.
py-check:
    uvx ruff check --target-version py311 main.py backend/ scripts/
    uvx ruff format --check --target-version py311 main.py backend/ scripts/
    python -c "import sys; sys.path.insert(0, '.'); import backend; print('backend imports OK;', len(backend.get_samples_list()), 'samples discovered')"

# Refresh the vendored examples/ copy from a local try-auroraview/auroraview checkout.
sync-examples checkout:
    python scripts/sync_examples.py {{checkout}}

check: test-interactions lint test-source test-sdk py-check test-host check-pack
