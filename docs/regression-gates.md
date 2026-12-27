# Regression checks for a shared Web SDK

The sample browser and assistant share a client. A response for the wrong sample, a
second launch from one click or an error that leaves the viewer spinning can all
survive compilation. Each check below observes a result at a different boundary.

| Check | Command in this repository | Failure condition |
| --- | --- | --- |
| Component contracts | `vx just test-source` | Broken focus return, unsafe source rendering, unrecoverable copy or an extra run request |
| Shared SDK | `vx just test-sdk` | Sample browsing loads providers, a stream is delivered twice or unmount removes another subscriber |
| Production bundle | `vx just test-interactions` | Missing or duplicate steps, unexpected host calls, runtime errors, stale source or a failed retry |
| Packed service | `vx just test-host` | Missing host bindings or optional providers block startup |
| Installed package | `vx just verify-pack` then `vx just smoke-packed` | Wrong executable, missing handlers, no matching sample reply or no later heartbeat |

Run `vx just install` first. The interaction check builds the production frontend,
loads the published event bridge and an isolated DOM, and substitutes a deterministic
peer at the IPC boundary. The peer only answers the expected read operations. It
cannot execute a sample or contact an AI provider. Each scenario starts in a new
process. The tests exercise search, an empty result, clearing a filter, a delayed
reply after dismissal, source rejection, retry, keyboard dismissal and focus.

## Reproduce a failure

1. Download the `gallery-interaction-report` artifact from the failing run. It stores
   the seed, scenario, named steps and failure codes. No page contents or IPC payloads
   belong in the report.
2. Use the reported command on the same commit, for example
   `vx just test-interactions 271828 12`. Try another seed only after saving the original.
3. Run the same scenario on its parent with that revision's own lockfile and build.
   Keep a minimal regression case for each confirmed failure.
4. Rebuild and check the affected native archive. Preserve the first failure when
   investigating timing issues. An automatic retry can obscure a startup race.

## Native acceptance

The DOM check cannot establish native hit testing, compositor behavior, scale,
window decorations or text legibility. The package test exercises the real
host and renderer but only asserts the startup protocol. Before qualifying a visible
change, use the project DCC-CUA route and bind its runtime, PID and HWND to a
verified executable. Record that window continuously with StageCut, including
the trigger, intermediate state and result. Open a source preview, check the
file and code, dismiss it and verify that focus returns. Confirm the process
console did not start a sample. Repeat for a narrow panel and a desktop window,
including high DPI, keyboard access, reduced motion and high contrast.

Keep the frontend, package, native UI and real-provider results separate.
If a target cannot be exercised, record the missing evidence explicitly.
Do not store session data, raw source, tokens or private desktop captures in CI logs.

## References

| Design choice | Primary reference |
| --- | --- |
| Exercise the assembled UI and wait for operation-specific results | [DeepSeek Harness web tests](https://github.com/deepseek-ai/deepseek-harness/blob/22f5e5ba5fe4990824a6d5101e75d752763d9ac0/apps/web/tests/README.md) |
| Separate installation, fault recovery and actual window qualification | [DeepSeek desktop verification](https://github.com/deepseek-ai/deepseek-harness/blob/22f5e5ba5fe4990824a6d5101e75d752763d9ac0/apps/desktop/tests/README.md) |
| Keep each scenario isolated and surface JavaScript errors | [DCC Buddy Desktop](https://github.com/dcc-mcp/dcc-mcp-desktop/blob/c5ba9e63e6bf6d78a8333e74acec7d6edf661fe5/docs/testing/real-window-e2e.md) · [Runtime checks](https://github.com/dcc-mcp/dcc-mcp-desktop/blob/c5ba9e63e6bf6d78a8333e74acec7d6edf661fe5/scripts/lib/e2e-runtime-tripwire.mjs) |
| Test user-visible outcomes and component states | [Playwright](https://playwright.dev/docs/best-practices) · [Storybook](https://storybook.js.org/docs/writing-tests/interaction-testing/?renderer=react) |
| Keep native evidence distinct from mock-runtime evidence | [Tauri](https://tauri.app/develop/tests/) · [Electron](https://www.electronjs.org/docs/latest/tutorial/automated-testing) |
| Review changes against approved visual references | [Chromatic](https://www.chromatic.com/docs/visual/) |
