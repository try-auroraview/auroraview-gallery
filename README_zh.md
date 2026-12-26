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
`packages/auroraview-ai/src`，并安装其依赖。示例列表和 AI 面板共用 `@auroraview/sdk/react`。
`package-lock.json` 固定了 npm 版本和文件摘要。运行 `vx just test-sdk` 可检查两个入口能否共用已安装的客户端，
并验证关闭面板后能否正确取消消息订阅。宿主负责原生通信和授权，界面只接收有明确接口的客户端。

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

Windows x64、Linux x64 和两种 macOS 架构都会执行 `vx just smoke-packed`。
测试从校验后的归档中解出程序，在临时目录启动，检查接口注册、示例请求与非空响应的 ID
是否匹配，以及后续心跳。Linux CI 使用 Xvfb 和独立的 D-Bus 会话。
`pack-output/smoke.json` 只保留测试结论。界面显示需要另行实机验收。

首次启动只加载宿主、packaging、PyYAML、HTTPX 及其锁定依赖。
打包时会用独立解释器验证完整的 AI 环境，并将它存为一份离线资源。
打开 AI 面板时校验 SHA-256，再解压到应用缓存。相同版本复用缓存，
无需联网下载或安装系统 Python。即使没有配置模型服务，用户仍可浏览示例。

Intel macOS 没有对应的 cryptography 预编译包。打包脚本校验 `upstream.toml` 中的源码归档及其在运行时锁文件中的摘要，
再用 `requirements-intel-build.txt` 固定的构建依赖和静态 OpenSSL 编译。安装运行时仍只接受带摘要的二进制包。

## 独立发布

Gallery 自行管理发布包。CLI 和宿主 wheel 取自 `upstream.toml` 指定的同一套完整 Core 发布产物，
升级时同步更新 `requirements.txt`。Web SDK 版本独立维护。
维护者创建与 Gallery 清单一致的 `gallery-vX.Y.Z` 标签后，CI 会重新构建并验证全部四个平台的包。
所有归档及对应清单通过校验后，才会生成带 `SHA256SUMS` 的发布草稿，供维护者确认发布。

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
