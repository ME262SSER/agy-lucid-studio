# AGY Lucid Studio (`agy-lucid-studio`)

简体中文 | [English](./README.en.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Sister Project: dsh-lucid-studio](https://img.shields.io/badge/Sister%20Project-dsh--lucid--studio-0ea5e9)](https://github.com/ME262SSER/dsh-lucid-studio)

极简全画布动态视频 / 静态图片壁纸插件，适用于 **Google Antigravity 2.x** 桌面端。融合 **Liquid Glass SVG 液态玻璃折射**、**左下角上下文 / 速率 / 配额状态卡** 与 **4 视图 Token 与费用监控台**，无需修改官方安装包或 `app.asar`。

> 姊妹项目：如果你同时使用 **DeepSeek Harness Desktop**，欢迎查看视觉与交互 100% 对齐的 **[dsh-lucid-studio](https://github.com/ME262SSER/dsh-lucid-studio)**。

> [!IMPORTANT]
> **使用建议（推荐深色模式）**：当前版本（v1.0.0）的**浅色模式（Light Mode）**适配尚不完善、观感不佳（姊妹项目 `dsh-lucid-studio` 尤为明显）。**强烈建议开启夜间 / 深色模式（Dark Mode）使用**，以获得最佳液态玻璃与监控台体验。

---

## 核心特性

- **零破坏原生插件架构**：以标准 Antigravity 插件 + 本地 Sidecar（Node.js）与回环 CDP 注入运行，完全不改动官方二进制文件与 `app.asar`。
- **全画布动态视频 / 图片壁纸**：内置本地回环 HTTP `206 Partial Content` 字节范围流式媒体服务，支持 `.mp4`、`.webm`、`.mov`、`.m4v` 与 `.png`、`.jpg`、`.jpeg`、`.webp`、`.gif`、`.avif`，并提供 16:9 缩略图画廊、拖拽/多选导入、下一张/随机切换、启动/定时自动轮播及可选 `ffmpeg` 1080p30 转码。
- **Liquid Glass SVG 液态玻璃光学质感**：使用 Chromium 原生 SVG `feDisplacementMap` 滤镜实现边缘折射、镜面高光与斜向反光；仅在静态侧栏与底部输入框启用磨砂玻璃，滚动消息流与代码块保持无模糊锐利渲染，针对夜间 / 深色模式深度调校（浅色模式尚在完善中）。
- **播放与画面实时微调**：支持倍速（`0.25x` – `2.00x`）、定格画面、静音与音量调节，以及亮度、对比度、饱和度、焦点位置（`X / Y`）与缩放比例（`mediaScale`），可在设置面板中半透明实时预览。
- **左下角状态卡 + 快捷控制台**：显示当前会话上下文占用百分比、自动压缩阈值滑块、一键压缩、纯流式解码速率（`tok/s`）与模型配额重置倒计时；支持折叠为单行胶囊，点击表盘按钮弹出液态玻璃快捷控制台（切壁纸、定格、静音、调模糊/压暗、看今日用量、直达监控台与设置）。
- **4 视图 Token 与费用监控台**：包含「总览」「调用明细」「工具与耗时」「全部会话」四个视图，支持今日 / 近 7 天 / 近 30 天 / 全部时间范围及 **美元（`$`）/ 人民币（`¥`）** 一键切换。数据来自本地只读 SQLite 会话日志。
- **原生设置集成 + Sidecar 面板**：完整设置项直接嵌入 Antigravity「设置 → Lucid Studio」，同时保留右侧 Sidecar 快捷调节面板。

---

## 效果预览

> 演示壁纸仅用于界面效果展示，本仓库不包含任何第三方受版权保护的壁纸视频素材。

### 动态效果演示（雪林壁纸 + 液态玻璃侧栏 + 状态卡展开 / 收起）
![Live Demo](./docs/assets/preview-demo.webp)

### 1. 主界面（雪林动态壁纸 + 液态玻璃输入框）
![Main UI - Snowy Forest](./docs/assets/preview-home-snow.jpg)

### 2. 主界面（薄雾草地动态壁纸）
![Main UI - Misty Grass](./docs/assets/preview-home-grass.jpg)

### 3. 4 视图 Token 与费用监控台
![Monitor Dashboard](./docs/assets/preview-monitor.jpg)

### 4. 原生设置页壁纸画廊与半透明实时预览
![Settings Live Preview](./docs/assets/preview-settings.jpg)

---

## 安装与使用

### 前置要求

- **Google Antigravity 2.x** 桌面端
- **Node.js**（建议 v22+，用于支持内置 `node:sqlite` 本地遥测解析；缺少时背景美化仍可正常运行）
- （可选）`ffmpeg`：用于将大体积或高帧率视频一键转码为轻量 1080p30 MP4

### 1. 克隆到 Antigravity 插件目录

**Windows (PowerShell)**
```powershell
git clone https://github.com/ME262SSER/agy-lucid-studio.git "$env:USERPROFILE\.gemini\config\plugins\agy-lucid-studio"
```

**macOS / Linux**
```bash
git clone https://github.com/ME262SSER/agy-lucid-studio.git ~/.gemini/config/plugins/agy-lucid-studio
```

### 2. 启用插件并带上调试端口启动 Antigravity

1. 在 Antigravity 的「插件」页面确认 **AGY Lucid Studio** 已启用。
2. 插件通过本机回环 CDP 挂载样式与界面。若侧边面板提示未连接，请为 Antigravity 启动快捷方式附加以下启动参数后重启：
   ```text
   --remote-debugging-port=0
   ```
   （也可使用固定本地端口，例如 `--remote-debugging-port=9222`。）

### 3. 导入壁纸

打开 **设置 → Lucid Studio**（或点击左下角状态卡的表盘图标打开快捷控制台），拖入或选择你自己的本地视频 / 图片即可生效。

### 壁纸目录解析规则

- 若设置了环境变量 `AGY_LUCID_STUDIO_MEDIA_DIR`，优先使用该目录；
- 否则若本机已存在 `~/.dsh/dsh-lucid-studio/media`（同时安装了姊妹项目 `dsh-lucid-studio`），自动共用该壁纸库；
- 否则默认使用 `~/.gemini/config/agy-lucid-studio/media`。

配置文件默认保存在 `~/.gemini/config/agy-lucid-studio/config.json`。

---

## 配置项一览

所有参数均可在 **设置 → Lucid Studio** 中可视化调节并原子写入本地 `config.json`：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 是否启用动态背景主题 |
| `mediaPath` | `""` | 当前激活的壁纸文件绝对路径 |
| `dimOpacity` | `0.18` | 画布背景压暗遮罩透明度（`0.00` – `0.85`） |
| `cardOpacity` | `0.20` | AI 回复与步骤卡片不透明度（`0.04` – `0.90`） |
| `bubbleOpacity` | `0.24` | 用户消息气泡不透明度（`0.04` – `0.92`） |
| `sidebarOpacity` | `0.20` | 左侧栏磨砂不透明度（`0.04` – `0.92`） |
| `composerOpacity` | `0.22` | 底部输入框磨砂不透明度（`0.04` – `0.92`） |
| `blurPx` | `8` | 磨砂模糊半径（`0` – `32` px） |
| `borderRadiusPx` | `20` | 悬浮圆角大小（`8` – `28` px） |
| `pauseOnModal` | `false` | 打开弹窗时暂停背景视频 |
| `playbackRate` | `1.0` | 视频播放倍速（`0.25` – `2.00`） |
| `videoPaused` | `false` | 定格 / 暂停背景视频 |
| `muted` | `true` | 静音播放 |
| `volume` | `0.30` | 背景视频音量（`0.00` – `1.00`） |
| `brightness` | `1.00` | 画面亮度（`0.30` – `1.80`） |
| `contrast` | `1.00` | 画面对比度（`0.50` – `1.80`） |
| `saturate` | `1.00` | 画面饱和度（`0.00` – `2.00`） |
| `posX` | `50` | 水平焦点百分比（`0` – `100`） |
| `posY` | `50` | 垂直焦点百分比（`0` – `100`） |
| `mediaScale` | `1.00` | 画面缩放倍率（`1.00` – `2.00`） |
| `rotateOnStartup` | `false` | 启动时自动切换壁纸 |
| `rotateIntervalMin` | `0` | 定时轮播间隔分钟数（`0` 关闭，最大 `240`） |
| `rotateOrder` | `"sequential"` | 轮播顺序（`"sequential"` / `"random"`） |
| `liquidGlass` | `true` | 是否启用 SVG 边缘折射与镜面高光 |
| `refractionStrength` | `14` | 液态边缘折射强度（`0` – `40`） |
| `specularIntensity` | `0.72` | 镜面棱边高光强度（`0.00` – `1.00`） |
| `dockEnabled` | `true` | 是否显示左下角状态卡 |
| `dockCollapsed` | `false` | 左下角状态卡是否折叠为单行胶囊 |
| `dockPoolPref` | `null` | 配额卡片默认展示的模型池索引（`null` / `0` / `1`） |
| `autoCompactEnabled` | `false` | 是否启用自动触发上下文压缩 |
| `autoCompactThreshold` | `80` | 自动压缩触发阈值百分比（`40` – `95`） |
| `monitorEnabled` | `true` | 是否显示左侧栏「监控台」入口 |
| `monitorCurrency` | `"usd"` | 监控台默认币种（`"usd"` / `"cny"`） |

---

## 本地测试

```bash
node --test sidecars/lucid_studio/lucid_studio.test.mjs
```

---

## 致谢与开源来源

本项目的本地只读遥测引擎、部分回环工具以及监控台/状态卡设计复用或改编自开源项目 **[hongyanmo/agy-beautify](https://github.com/hongyanmo/agy-beautify)**（MIT License，`Copyright (c) 2026 Kaora (hongyanmo)`）。

完整的文件溯源与原版 MIT 许可全文见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。

---

## 免责声明

- **本项目为非官方社区插件，与 Google / Antigravity 及 DeepSeek 无官方关联。**
- 插件仅通过官方插件机制、本地 Sidecar 与回环 CDP 注入实现界面外观定制与本地只读遥测展示，不修改官方安装包或 `app.asar`。
- 本仓库**不包含**任何第三方受版权保护的壁纸视频或品牌商标素材；用户需自行导入合法获得的本地媒体文件。

---

## 许可证

本项目基于 [MIT License](./LICENSE) 开源。
