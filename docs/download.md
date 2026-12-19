---
title: 下载
---

# 下载 SPlayer Next ME

下方会自动从本分支的 GitHub Releases 拉取所选通道的最新版本，并根据你的系统推荐合适的安装包。默认优先选择 Stable 正式版；若本分支尚未发布正式版，会自动切换到可用的 CI 构建版。所有下载均直接来自 GitHub Releases。

<DownloadPage />

## 更新通道

| 通道       | 适合人群                   | 可收到的版本               | 版本格式示例            |
| ---------- | -------------------------- | -------------------------- | ----------------------- |
| **Stable** | 日常使用                   | 本分支手动发布的正式版     | `1.2.1`                 |
| **CI**     | 想提前体验新改动、协助验证 | 通过测试后生成的预发布构建 | `1.2.1-CI.1215.9497044` |

本分支正式版仅手动触发，先运行测试再打包；CI 构建版在相关改动推送并通过构建后发布，说明中会包含不稳定提示、本次变更与比较链接。应用内的更新设置还提供「原版正式版」通道，可切换回上游 SPlayer-Next 的正式版本。不同通道的版本号与可用资源可能不同，切换前请留意。

## 其他获取方式

- **历史版本**：前往本分支的 [GitHub Releases](https://github.com/MiaowCham/SPlayer-Next-ME/releases) 查看全部发布记录。
- **上游正式版**：可在 [上游 Releases](https://github.com/SPlayer-Dev/SPlayer-Next/releases) 获取原版 SPlayer-Next（不包含本分支的特色改动）。
- **构建产物**：可在本分支的 [GitHub Actions](https://github.com/MiaowCham/SPlayer-Next-ME/actions) 查看构建记录与产物（下载产物需登录 GitHub）。

## 安装提示

- **Windows**：提供安装版（含自动更新）与单文件便携版，按需选择。
- **macOS**：首次打开若提示「应用已损坏」或无法验证，请参考 [Mac 应用显示已损坏](/troubleshooting/macos-damaged)。
- **Linux**：不确定发行版格式时优先选择 AppImage；启动异常可参考 [Ubuntu 沙箱启动失败](/troubleshooting/ubuntu-sandbox)。

## Linux 安装

### Arch Linux

Arch Linux 中文社区仓库中的 `splayer-next` 包由社区维护并跟随上游版本，不保证包含本分支的歌词管理与播放页改动。想体验本分支功能，请优先使用本页提供的本分支安装包或从源代码构建。

如仍希望安装社区源中的上游版本，可按以下方式使用 [Arch Linux 中文社区仓库](https://www.archlinuxcn.org/archlinux-cn-repo-and-mirror/)。

若还未配置 Arch Linux 中文社区仓库，前往 [Wiki](https://wiki.archlinuxcn.org/zh/Arch_Linux_%E4%B8%AD%E6%96%87%E7%A4%BE%E5%8C%BA%E4%BB%93%E5%BA%93) 进行配置

若已配置，可直接安装：

```bash
sudo pacman -S splayer-next
```

该仓库另提供调试符号包，排查崩溃时可用：

```bash
sudo pacman -S splayer-next-debug
```

> [!IMPORTANT]
> 如果遇到软件包过期（out-of-date）或者打包问题造成的运行错误，**请不要在本项目仓库反馈，而是向 Arch Linux 中文社区仓库反馈**
>
> 前往 [此处](https://github.com/archlinuxcn/repo/issues/new/choose) 建立 issue
>
> 或者向软件包维护者[发送邮件](mailto:nlsdt@archlinuxcn.org)\<nlsdt@archlinuxcn.org>进行反馈

### Linux 安装包选择

| 格式     | 适用发行版                   |
| -------- | ---------------------------- |
| AppImage | 通用 Linux，无需安装         |
| deb      | Debian、Ubuntu、Linux Mint   |
| rpm      | Fedora、RHEL、openSUSE       |
| pacman   | Manjaro                      |
| tar.gz   | 通用压缩包，适合手动解压运行 |

```bash
# AppImage
chmod +x ./splayer-next-*.AppImage
./splayer-next-*.AppImage # 直接运行
./splayer-next-*.AppImage --appimage-extract # 或解压到 squashfs-root 目录

# deb
sudo apt install ./splayer-next-*.deb

# rpm
sudo dnf install ./splayer-next-*.rpm # Fedora
sudo zypper install ./splayer-next-*.rpm # openSUSE

# pacman
sudo pacman -U ./splayer-next-*.pacman

# 压缩包
tar -xzf ./splayer-next-*.tar.gz
cd splayer-next-*/
./SPlayer-Next
```
