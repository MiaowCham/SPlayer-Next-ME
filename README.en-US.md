<div align="center">

<img alt="SPlayer Next ME logo" width="120" height="120" src="public/icons/favicon.png" />

<h2>SPlayer Next ME</h2>

<p>🎵 A personal SPlayer-Next branch with a lyric-first focus: refined lyric management, word-by-word rendering and a polished full-screen player</p>

<blockquote>
<p><strong>About this fork:</strong> This branch is a fork developed from <a href="https://github.com/SPlayer-Dev/SPlayer-Next"><strong>SPlayer-Dev/SPlayer-Next</strong></a>.</p>
</blockquote>

[![Release](https://img.shields.io/github/v/release/MiaowCham/SPlayer-Next-ME)](https://github.com/MiaowCham/SPlayer-Next-ME/releases)
[![License](https://img.shields.io/github/license/MiaowCham/SPlayer-Next-ME)](https://github.com/MiaowCham/SPlayer-Next-ME/blob/feat/lyrics-manager-dev/LICENSE)
[![PRs](https://img.shields.io/github/issues-pr/MiaowCham/SPlayer-Next-ME?label=PRs)](https://github.com/MiaowCham/SPlayer-Next-ME/pulls?q=is%3Apr+is%3Aopen+base%3Afeat%2Flyrics-manager-dev)
[![Commits ahead of upstream](https://img.shields.io/github/commits-difference/MiaowCham/SPlayer-Next-ME?base=SPlayer-Dev%3Adev&head=feat%2Flyrics-manager-dev&label=ahead%20of%20upstream)](https://github.com/MiaowCham/SPlayer-Next-ME/compare/SPlayer-Dev%3Adev...feat%2Flyrics-manager-dev)

**English** | [简体中文](./README.md)

</div>

---

## Fork highlights

- **Lyric optimization (Alpha)** — Generate translations and pronunciation per version. Follow the interface language or set a translation target. Merge contiguous CJK syllables of similar duration without changing source files.
- **Local pronunciation** — Built-in Mandarin Pinyin, Cantonese Jyutping and Korean romanization. Cantonese is detected automatically and can be overridden per lyric version. Japanese requires a separate dictionary download.
- **DeepSeek protocol** — Select DeepSeek in AI model settings and enter just the API key.
- **Folder management** — Manage library roots and exclude or restore subfolders without deleting files.
- 🗂️ **End-to-end lyric management** — Manage online and local lyric libraries in one place.
- 🎼 **Enhanced dual lyric engines** — AMLL and the default lyric engine enhanced together for a lyric experience closer to Apple Music.
- 🎨 **Full-screen player and AM-style backgrounds** — Reworked full-screen AM and SPAM layouts, with added AM-style dynamic backgrounds.
- 🔁 **Smoother playback and queue** — Deeply recreates Apple Music's playback controls and queue mechanics.
- ⚙️ **Completely rebuilt settings** — Settings reworked from the ground up with a mature multi-level layout, so configuration no longer feels overwhelming.
- 🧩 **Experience and detail polish** — More small refinements for smoother everyday use.

## Features

- 🎵 **Broad format support** — MP3, FLAC, WAV, AAC, OGG, APE and more, decoded via FFmpeg
- 📝 **Rich lyrics** — LRC / QRC / YRC / TTML with word-by-word highlighting and translations, plus desktop, Dynamic Island and taskbar lyric windows
- 🌐 **Streaming services** — Subsonic / Navidrome / Jellyfin / Emby (multi-server, auto-connect)
- 🖥️ **Cross-platform** — Windows / macOS / Linux
- 🎚️ **Audio spectrum** — real-time FFT visualization
- 🏷️ **Metadata editing** — edit local track tags and cover art
- ⬇️ **Downloads** — built-in download manager
- 🎧 **System media integration** — Windows SMTC / Linux MPRIS / macOS Now Playing + Discord RPC
- ⚡ **High-performance audio engine** — FFmpeg + Rust
- 🎨 **Adaptive theming** — cover-based colors, Light / Dark / Auto
- 📈 **Last.fm scrobbling**

## Development

### Requirements

- **Node.js** >= 24
- **pnpm** >= 12 (`packageManager` is `pnpm@12.15.0`)
- **Rust toolchain** (needed to build the native modules; see below)

### Native modules

Core performance features are powered by Rust-based native modules:

| Module          | Description                                                                        |
| --------------- | ---------------------------------------------------------------------------------- |
| `audio-engine`  | High-performance audio decoding (FFmpeg), playback, FFT spectrum, cover extraction |
| `media-ctrl`    | System media controls + Discord Rich Presence                                      |
| `taskbar-lyric` | Native Windows taskbar lyric rendering                                             |

`pnpm dev` and `pnpm build` compile the native modules automatically. For UI-only work, set `SKIP_NATIVE_BUILD=true` to skip Rust builds.

### Getting started

```bash
# 1. Install dependencies
pnpm install

# 2. Start development (builds debug native modules, then launches Electron)
pnpm dev
```

### Building

```bash
pnpm build         # Full build: clean → native → typecheck → electron-vite

pnpm build:win     # Package for Windows
pnpm build:mac     # Package for macOS
pnpm build:linux   # Package for Linux (AppImage / deb / rpm / tar.gz / pacman)
```

> By default, only the current platform and architecture are built. Cross-compilation is not supported.

### Other scripts

```bash
pnpm typecheck        # tsc + vue-tsc (node and web targets)
pnpm lint             # ESLint
pnpm test             # Node and Vitest suites
pnpm format           # Prettier
pnpm build:native     # Build Rust native modules only (add --dev for a debug build)
```

See the [contributing guide](./docs/en/contributing.md) for more development conventions.

## Acknowledgements

This fork builds on the work of upstream and many open-source projects. Special thanks to:

- [SPlayer-Dev/SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next) — the upstream project, providing the player architecture, core features and full ecosystem
- [SPlayer-Dev/SPlayer](https://github.com/SPlayer-Dev/SPlayer) — predecessor to SPlayer-Next
- [applemusic-like-lyrics](https://github.com/Steve-xmh/applemusic-like-lyrics) — AMLL lyric rendering component library
- [WXRIW/Lyricify-Backgrounds](https://github.com/WXRIW/Lyricify-Backgrounds) — reference for porting the AM-style dynamic backgrounds
- [NeteaseCloudMusicApiEnhanced](https://github.com/neteasecloudmusicapienhanced/api-enhanced) — NCM API backup and enhancements

Thanks also to this fork's contributors and to the authors of dependencies such as pinyin-pro. Third-party components and licenses are listed in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

## License

This branch is open-sourced under the upstream [GNU Affero General Public License v3.0 (AGPL-3.0)](https://www.gnu.org/licenses/agpl-3.0.html) license and retains the original project's copyright and attribution.

- **Modification & distribution:** any modification or distribution must also be released under **AGPL-3.0**, with the complete source code provided.
- **Derivative works:** must adopt **AGPL-3.0** as well, and must retain this project's license and copyright notice in an appropriate place.
- **Attribution:** the original author and copyright information must be preserved. You may add your own notice for a derivative work, but you must not remove or alter the original.
- **Commercial use:** if used for sale or any other for-profit purpose, the source code and a link to the original project must be provided. Because this project relies on third-party services, commercial use may carry legal risk.
- **No warranty:** the software is provided "as is", without warranty of any kind, as described in AGPL-3.0.

## Disclaimer

This is an unofficial fork maintained personally and does not represent the official releases or positions of upstream SPlayer-Next. This project is intended for personal learning and research only, and must not be used for commercial or unlawful purposes. Some features rely on third-party APIs; users are solely responsible for ensuring their use complies with the relevant laws, regulations, and service agreements. The authors accept no liability for any direct or indirect consequences arising from the use of this project.
