<div align="center">

<img alt="SPlayer Next ME logo" width="120" height="120" src="public/icons/favicon.png" />

<h2>SPlayer Next ME</h2>

<p>🎵 以歌词体验为重心的 SPlayer-Next 个人分支，打磨歌词管理、逐词渲染与全屏播放器</p>

<blockquote>
<p><strong>分支说明：</strong>本分支基于 <a href="https://github.com/SPlayer-Dev/SPlayer-Next"><strong>SPlayer-Dev/SPlayer-Next</strong></a> 二次开发</p>
</blockquote>

[![Release](https://img.shields.io/github/v/release/MiaowCham/SPlayer-Next-ME)](https://github.com/MiaowCham/SPlayer-Next-ME/releases)
[![License](https://img.shields.io/github/license/MiaowCham/SPlayer-Next-ME)](https://github.com/MiaowCham/SPlayer-Next-ME/blob/feat/lyrics-manager-dev/LICENSE)
[![PRs](https://img.shields.io/github/issues-pr/MiaowCham/SPlayer-Next-ME?label=PRs)](https://github.com/MiaowCham/SPlayer-Next-ME/pulls?q=is%3Apr+is%3Aopen+base%3Afeat%2Flyrics-manager-dev)
[![Commits ahead of upstream](https://img.shields.io/github/commits-difference/MiaowCham/SPlayer-Next-ME?base=SPlayer-Dev%3Adev&head=feat%2Flyrics-manager-dev&label=ahead%20of%20upstream)](https://github.com/MiaowCham/SPlayer-Next-ME/compare/SPlayer-Dev%3Adev...feat%2Flyrics-manager-dev)

[English](./README.en-US.md) | **简体中文**

</div>

---

## 特色更新

- 🗂️ **全流程歌词管理** —— 统一管理在线与本地歌词库
- 🎼 **双歌词引擎增强** —— AMLL 与默认歌词引擎同步增强，追求更接近 Apple Music 的歌词体验
- 🎨 **全屏播放页与 AM 风格背景** —— 重构 AM、SPAM 全屏布局，增加 AM 风格动态背景
- 🔁 **更顺手的播控与队列** —— 深度还原 Apple Music 的播控与队列机制
- ⚙️ **完全重构的设置页** —— 完全重构设置选项，参考现有成熟多级设置排布，让设置不再眼花缭乱
- 🧩 **体验与细节修复** —— 更多细节体验优化，让日常使用更加丝滑
- 🎵**歌词优化（Alpha）** —— 按版本补全翻译与发音，自动跟随界面语言或指定翻译语言。可合并时间相连、时值接近的 CJK 单字音节，保留歌词源文件

## 功能特性

- 🎵 **广泛的格式支持** —— MP3、FLAC、WAV、AAC、OGG、APE 等，基于 FFmpeg 解码
- 📝 **丰富的歌词** —— LRC / QRC / YRC / TTML，逐字高亮与翻译，支持桌面、灵动岛、任务栏歌词窗口
- 🌐 **流媒体服务** —— Subsonic / Navidrome / Jellyfin / Emby（多服务器、自动连接）
- 🖥️ **跨平台** —— Windows / macOS / Linux
- 🎚️ **音乐频谱** —— 实时 FFT 可视化
- 🏷️ **元信息编辑** —— 编辑本地曲目标签与封面
- ⬇️ **下载** —— 内置下载管理器
- 🎧 **系统媒体集成** —— Windows SMTC / Linux MPRIS / macOS Now Playing + Discord RPC
- ⚡ **高性能音频引擎** —— FFmpeg + Rust
- 🎨 **自适应主题** —— 基于封面取色，Light / Dark / Auto
- 📈 **Last.fm Scrobble**

## 开发

### 环境要求

- **Node.js** >= 24
- **pnpm** >= 12（`packageManager` 为 `pnpm@12.15.0`）
- **Rust 工具链**（构建原生模块所需，见下）

### 原生模块

核心性能特性由 Rust 编写的原生模块提供：

| 模块            | 说明                                               |
| --------------- | -------------------------------------------------- |
| `audio-engine`  | 高性能音频解码（FFmpeg）、播放、FFT 频谱、封面提取 |
| `media-ctrl`    | 系统媒体控制 + Discord Rich Presence               |
| `taskbar-lyric` | Windows 任务栏歌词原生渲染                         |

`pnpm dev` 与 `pnpm build` 会自动编译原生模块。只做界面开发、想跳过 Rust 编译时可设置 `SKIP_NATIVE_BUILD=true`。

### 快速开始

```bash
# 1. 安装依赖
pnpm install

# 2. 启动开发（先以 debug 构建原生模块，再启动 Electron）
pnpm dev
```

### 构建

```bash
pnpm build         # 完整构建：清理 → 原生模块 → 类型检查 → electron-vite

pnpm build:win     # 打包 Windows
pnpm build:mac     # 打包 macOS
pnpm build:linux   # 打包 Linux（AppImage / deb / rpm / tar.gz / pacman）
```

> 默认仅构建当前平台和架构，暂不支持交叉编译。

### 其他脚本

```bash
pnpm typecheck        # tsc + vue-tsc（node + web 双目标）
pnpm lint             # ESLint
pnpm test             # Node 与 Vitest 测试
pnpm format           # Prettier
pnpm build:native     # 仅构建 Rust 原生模块（加 --dev 为 debug 构建）
```

更多开发约定见 [贡献指南](./docs/contributing.md)。

## 致谢

本分支建立在上游工作与众多开源项目之上，特别感谢：

- [SPlayer-Dev/SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next) —— 上游项目，提供播放器架构、核心功能与完整生态
- [SPlayer-Dev/SPlayer](https://github.com/SPlayer-Dev/SPlayer) —— SPlayer-Next 的前代项目
- [applemusic-like-lyrics](https://github.com/Steve-xmh/applemusic-like-lyrics) —— AMLL 歌词显示组件库
- [WXRIW/Lyricify-Backgrounds](https://github.com/WXRIW/Lyricify-Backgrounds) —— AM 风格动态背景的移植参考
- [NeteaseCloudMusicApiEnhanced](https://github.com/neteasecloudmusicapienhanced/api-enhanced) —— NCM API 备份与增强

以及：本分支贡献者与 pinyin-pro 等依赖的作者。  
第三方组件与许可证信息见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。

## 开源许可

本分支基于上游的 [GNU Affero General Public License v3.0 (AGPL-3.0)](https://www.gnu.org/licenses/agpl-3.0.html) 许可开源，并保留原项目的版权与署名。

- **修改与分发：** 任何修改或分发都必须同样基于 **AGPL-3.0**，并一并提供完整源代码。
- **派生作品：** 必须同样采用 **AGPL-3.0**，并在适当位置保留本项目的许可与版权信息。
- **署名：** 必须保留原作者及版权信息。可为二次开发添加你自己的署名，但不得移除或篡改原始信息。
- **商业用途：** 如用于售卖或其他盈利用途，必须提供源代码及原项目链接。由于本项目涉及第三方服务，商业使用可能存在法律风险。
- **免责：** 本软件按「现状」提供，不附带任何形式的担保，详见 AGPL-3.0。

## 免责声明

本分支是个人维护的非官方分支，不代表上游 SPlayer-Next 的官方发布或立场。本项目仅供个人学习与研究使用，禁止用于商业及非法用途。部分功能依赖第三方 API，使用者须自行确保其使用符合相关法律法规及服务协议。对于因使用本项目而产生的任何直接或间接后果，作者不承担任何责任。
