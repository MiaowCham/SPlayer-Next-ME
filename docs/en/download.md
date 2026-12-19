---
title: Download
---

# Download SPlayer Next ME

The list below fetches the latest release for the selected channel from this fork's GitHub Releases and recommends a package for your system. Stable is preferred by default; if this fork has no stable release yet, it automatically switches to the available CI build. All downloads come directly from GitHub Releases.

<DownloadPage />

## Release channels

| Channel    | Intended audience                             | Releases received                        | Example                 |
| ---------- | --------------------------------------------- | ---------------------------------------- | ----------------------- |
| **Stable** | Everyday use                                  | Manually published releases of this fork | `1.2.1`                 |
| **CI**     | Trying new changes early and helping validate | Pre-release builds produced after tests  | `1.2.1-CI.1215.9497044` |

Stable releases of this fork are dispatched manually after tests pass. CI builds are published after relevant changes are pushed and built; their notes include an instability notice, the included commits and a compare link. Update settings in the app also offer an **Upstream stable** channel for stable releases from upstream SPlayer-Next. Version numbers and assets can differ between channels, so check before switching.

## Other sources

- **Previous versions:** Browse all releases of this fork on [GitHub Releases](https://github.com/MiaowCham/SPlayer-Next-ME/releases).
- **Upstream stable:** Get upstream SPlayer-Next from [upstream Releases](https://github.com/SPlayer-Dev/SPlayer-Next/releases) (without this fork's changes).
- **Build artifacts:** Inspect workflow runs and artifacts in this fork's [GitHub Actions](https://github.com/MiaowCham/SPlayer-Next-ME/actions). Downloading artifacts requires a GitHub account.

## Installation notes

- **Windows:** Choose the installer for automatic updates or the single-file portable build.
- **macOS:** If macOS reports that the app is damaged or cannot verify it, see [macOS reports a damaged app](/en/troubleshooting/macos-damaged).
- **Linux:** Choose AppImage if you are unsure which package format your distribution uses. See [Ubuntu sandbox startup failure](/en/troubleshooting/ubuntu-sandbox) for launch errors.

## Linux installation

### Arch Linux

The `splayer-next` package in the Arch Linux Chinese Community Repository is maintained by the community and follows upstream; it is not guaranteed to include this fork's lyric management or player changes. To try this fork's features, prefer the fork packages offered on this page or build from source.

If you still want the upstream package from the community repository, it is available through the [Arch Linux Chinese Community Repository](https://www.archlinuxcn.org/archlinux-cn-repo-and-mirror/).

If the repository is not configured yet, follow the [wiki](https://wiki.archlinuxcn.org/zh/Arch_Linux_%E4%B8%AD%E6%96%87%E7%A4%BE%E5%8C%BA%E4%BB%93%E5%BA%93) to set it up.

Once configured, install it directly:

```bash
sudo pacman -S splayer-next
```

The repository also provides a debug symbols package, useful when investigating crashes:

```bash
sudo pacman -S splayer-next-debug
```

> [!IMPORTANT]
> If the package is out of date, or you run into an error caused by packaging, **please do not report it in this project's repository, but to the Arch Linux Chinese Community Repository**.
> Open an issue [here](https://github.com/archlinuxcn/repo/issues/new/choose), or [email the package maintainer](mailto:nlsdt@archlinuxcn.org).

### Linux package formats

| Format   | Distributions                                    |
| -------- | ------------------------------------------------ |
| AppImage | Distribution-independent; no installation needed |
| deb      | Debian, Ubuntu, Linux Mint                       |
| rpm      | Fedora, RHEL, openSUSE                           |
| pacman   | Manjaro                                          |
| tar.gz   | Generic archive for manual extraction            |

```bash
# AppImage
chmod +x ./splayer-next-*.AppImage
./splayer-next-*.AppImage
./splayer-next-*.AppImage --appimage-extract

# deb
sudo apt install ./splayer-next-*.deb

# rpm
sudo dnf install ./splayer-next-*.rpm
sudo zypper install ./splayer-next-*.rpm

# pacman
sudo pacman -U ./splayer-next-*.pacman

# Archive
tar -xzf ./splayer-next-*.tar.gz
cd splayer-next-*/
./SPlayer-Next
```
