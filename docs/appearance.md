# Gallery materials

The Gallery uses a translucent navigation rail and a quieter reading surface for source code. The header, search field, filters and sample cards use the same foreground and focus colors. Buttons remain discoverable without hover. Sidebar counts come from the host's current sample catalog.

The window owner supplies the outer frame. A compatible standalone launcher reserves `--av-titlebar-height` for native controls. Older launchers and DCC docks can use the same layout without a duplicate caption.

For interaction checks, see [regression gates](regression-gates.md). On desktop, test the source preview with keyboard and mouse, dismiss it, then check focus and confirm that no sample was started. Compare normal and high DPI, reduced motion and a narrow host.

## Design inputs

The source is [DCC Buddy Studio 0.2.0-rc.1](https://github.com/dcc-mcp/artwork/tree/29a830a3b32e3745afbcadd706adbb9e85d6ba18).
Use the following SHA-256 digests to verify the inputs when updating these materials.

| Input | SHA-256 |
| --- | --- |
| `studio/system.json` | `61b17ee077983f508677704f4c7c2b9d21bb7b165eb5ef31b9f7512eafbc52d6` |
| `studio/ui/tokens.css` | `e7608365c29d3410247bbb59c4cf671ce18bda3542c6b9a8ecee434884bc0649` |
| `studio/ui/hosts/profiles.json` | `81d6c9b9827cd7f1555f905634cba81936ce7d347f32ccc5e488b86bfea2584a` |
| `studio/brand/README.md` | `8a04db19a3d92adbe4cfe5d6483110d2ba9fab3a2e081490bf52005d25ca5081` |

The accent and foreground colors come from Studio. The application retains
its own AuroraView mark. Translucent navigation and solid reading surfaces follow
[Apple's material guidance](https://developer.apple.com/design/human-interface-guidelines/materials).
Interactive controls stay outside drag regions following the
[Windows title bar guidance](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/title-bar).
