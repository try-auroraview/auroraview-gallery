# AuroraView Gallery

[AuroraView](https://github.com/try-auroraview/auroraview) 功能、示例与组件的交互式展示应用。

![AuroraView Gallery](gallery_screenshot.png)

Gallery 是一个完整的 AuroraView 应用：Python 宿主（`main.py` 加 `backend/` 包）驱动
React + Vite 前端（`src/`）。它是团队演示和验证框架能力的应用，独立成仓后可以脱离框架
发版节奏自行迭代。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `main.py` | 入口。启动 WebView 并注册后端 API。 |
| `backend/` | Python 宿主：进程管理、子窗口、浏览器特性、遥测、依赖检查。 |
| `src/` | React + Vite 前端。 |
| `examples/` | Gallery 展示的 AuroraView 示例，为随仓库附带的副本，见下文。 |
| `assets/icons/` | 打包时使用的应用图标。 |
| `auroraview.pack.toml` | 独立可执行程序的打包配置。 |

## 快速开始

```bash
# Python 宿主（推荐 3.11，与 auroraview.pack.toml 一致）
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 前端
npm ci
npm run build          # 生成 dist/，宿主会加载它

# 运行
python main.py
```

前端迭代需要热更新时，可在一个终端跑 `npm run dev`，另一个跑 `python main.py`；
宿主加载 `dist/`，Vite 独立提供开发服务器。

## 开发与打包依赖

开发宿主使用 `requirements.txt` 指定的 PyPI wheel。CI 在 Windows 上检查未安装 AI 时的宿主导入。
开发 AI 面板时，将 `AURORAVIEW_AI_SRC` 指向
[auroraview-ai](https://github.com/try-auroraview/auroraview-ai) 仓库中的
`packages/auroraview-ai/src`，并安装其依赖。前端继续使用 `package-lock.json` 锁定的 npm SDK。

打包宿主使用同一 Core 发布版的 CLI 和 Python wheel，并从固定提交的归档构建 AI。
详见[独立打包](#独立打包)。

## 随仓附带的 `examples/` 目录

`examples/` 是 `try-auroraview/auroraview` 中示例的副本，因此全新克隆无需额外配置即可运行。
若要改用上游示例进行开发，直接把宿主指向该目录即可，无需改代码：

```bash
export AURORAVIEW_EXAMPLES_DIR=/path/to/auroraview/examples
python main.py
```

从上游刷新随仓副本：

```bash
python scripts/sync_examples.py /path/to/auroraview
```

脚本会列出变更并记录同步来源的上游 commit。

## 独立打包

在本仓库中通过 vx 执行以下命令。构建工具使用 Python 3.11.15，首次构建需要联网获取工具和依赖。

```bash
vx just check-pack
vx just install
vx just build
vx just pack
vx just verify-pack
```

`check-pack` 使用构建解释器离线检查契约，无需前端产物、Core 或 AI 源码检出和发布二进制。
`pack` 使用当前的 `dist/`，根据 `upstream.toml` 校验 CLI、wheel 和 AI 归档的 SHA-256，
命中 `.gallery-build/` 缓存时也会校验。AI 构建依赖由 `requirements-ai-build.txt` 锁定。
安装阶段使用 `requirements-pack.txt` 和两个本地 wheel，只允许通过哈希校验的二进制包。
更新锁文件时使用对应的输入文件。例如，更新打包依赖可运行
`vx uv pip compile requirements-pack.in -o requirements-pack.txt --python-version 3.11 --universal --generate-hashes --no-header --no-annotate`。

CLI 在不启动 Gallery 的情况下检查入口、原生扩展、AI、运行时和示例文件。
`pack-output/` 中的归档采用 Gallery 自身版本号和 Core 发布目标名称。
Windows CI 分开保存 ZIP 与 `receipt.json`。在相同平台将两者放入 `pack-output/`，
运行 `vx just verify-pack` 即可离线比对当前锁文件、归档及包内唯一可执行文件的摘要。
这项检查只能验证一致性，无法证明来源可信。

CI 在 Windows x64、Linux x64 和 macOS ARM64 上打包并校验归档。Linux 和 macOS ARM64
还会运行 `vx just smoke-packed`，从已校验的 tar.gz 解出程序，在临时目录实际启动。
Linux CI 使用 Xvfb 和独立的 D-Bus 会话。测试检查后端注册、前端请求示例列表后收到的
非空响应，以及随后的心跳。结束时清理进程组，只保留 `pack-output/smoke.json`。
这项测试不验收界面显示效果。Windows CI 只校验 ZIP。

macOS Intel 缺少锁定版本的 cryptography wheel。当前安装策略只允许经校验的二进制包，
因此该平台暂不加入打包矩阵。
发布仍由 Core 负责，进度见 [议题 #2](https://github.com/try-auroraview/auroraview-gallery/issues/2)。

## 已知债务

Gallery 在框架 monorepo 中从未被 CI 执行过 lint，拆仓时随之带来了 16 个既有的 lint 错误。

其中 4 个"未使用变量"实际是有意为之 —— 这些标识符带下划线前缀，是为保持签名对称而保留的，
因此 `eslint.config.js` 现已认可该约定。其余 12 个（`any` 类型、一处 `react-refresh`
导出、两处 `react-hooks/set-state-in-effect`）已降级为警告，保持可见但不阻塞 CI。

这些问题是真实存在且应当偿还的，但都不是本次拆仓引入的。执行 `npm run lint` 可查看当前清单。

## 开发

```bash
just install   # npm ci
just build     # 构建前端
just lint      # eslint
just check     # 构建 + lint + Python 检查
```

提交遵循 Conventional Commits。

## 许可证

[MIT](LICENSE)
