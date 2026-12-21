# Sample source preview

Open a sample card in a category or in search results. The code button opens the same dialog with Enter or Space. Tab and Shift+Tab stay inside. Escape, the close button or a backdrop click returns focus to the opener. Run Demo closes the dialog before the existing dependency check, console and launch flow take over.

## Shared boundary

| Responsibility | Owner |
| --- | --- |
| Focus return, keyboard loop, backdrop dismissal and entry animation | `AgentDialog` from `@auroraview/agent-ui/overlays` and `composer-overlays.css` |
| Actions, tooltips, accessible names and feedback indicators | `AgentIconButton` and `AgentStatusDot` from `@auroraview/agent-ui/collapsible` and `collapsible.css` |
| Reading by sample ID, Python highlighting, line numbers, clipboard, language and Run Demo | Gallery |

The source stays text. Highlighting is only a display step. Copy sends the host string unchanged and reports success when the clipboard write resolves. Missing files, empty files, disconnected hosts and failed reads show a message. Closing discards late results. The preview follows the document language (English or Chinese), uses the Gallery card colors and keeps the dark code surface. The gutter stays aligned while long lines scroll. Touch targets grow to 44 CSS pixels. Reduced motion disables the shared entry effect and local button transitions.

## Rebuild

Agent UI requires Node 22.12 or later and React 19. Gallery pins Node 22.23.5 for the frontend recipes and CI. Run the following from the repository root.

```sh
vx just install
vx just test-source
vx just build
vx just check-pack
vx just pack
vx just verify-pack
```

The frontend job runs `npm run test:source` after a clean install with engine checks enabled. The same tests run in `vx just check`, which also requires the development Python host dependencies in `requirements.txt`. The source tests mount the React components in a DOM simulator. Native window input and visual layout require separate acceptance.

The lockfile pins the [published v0.7.0 archive](https://github.com/try-auroraview/auroraview-agent-ui/releases/download/v0.7.0/auroraview-agent-ui-0.7.0.tgz) by SHA-512. The archive SHA-256 is `9e7d852007807890829d2023609cf8836ce1fa931b94d96f51716415665a6e67`. Its source tag resolves to `13b1473c7e0f5c6af60125b66915e82e40a11de7`. Installation requires access to GitHub Releases and npm. No adjacent repository, local tarball or unpublished file preview is required.

## Design inputs

The [Studio 0.2.0-rc.1 reference](https://github.com/dcc-mcp/artwork/tree/29a830a3b32e3745afbcadd706adbb9e85d6ba18) informs spacing, touch, focus and reading behavior. Gallery supplies its own theme. SHA-256 digests of the reviewed files follow.

```text
8eccf122f4645cc92f6100d7028b0c6386e68a5e1eead85608a1ebe7831e2480  README.md
61b17ee077983f508677704f4c7c2b9d21bb7b165eb5ef31b9f7512eafbc52d6  studio/system.json
af7547950ba44119ef2a4a95c30fc68d6cd6df18fae7edb6c9f5711c252827cf  studio/ui/README.md
e7608365c29d3410247bbb59c4cf671ce18bda3542c6b9a8ecee434884bc0649  studio/ui/tokens.css
8a04db19a3d92adbe4cfe5d6483110d2ba9fab3a2e081490bf52005d25ca5081  studio/brand/README.md
cfb2a0f71c6cbd18cb094f5b9593558ab769ec2861c964dbf5190dbb33c1a061  studio/ui/reading/contract.json
```
