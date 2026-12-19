# 架构设计

本文记录 SPlayer Next ME 的长期架构、技术选型与关键数据流。开发规范、验证命令和文档索引见 [AGENTS.md](./AGENTS.md)，已确定的设计取舍与被否决方案见 [DECISIONS.md](./DECISIONS.md)，歌词与背景的专题约束见 [docs/engineering/](./docs/engineering/)。

本分支基于 [SPlayer-Dev/SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next) 的上游架构，在歌词全流程、全屏播放页、原生背景与分通道发布上做了增强；进程边界与核心数据所有权沿用上游设计。

## 系统总览

| 层               | 主要位置                                   | 技术选型                                                        | 职责与选型原因                                                                           |
| ---------------- | ------------------------------------------ | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Electron 主进程  | `electron/main/`                           | Electron、Node.js、SQLite、类型化 IPC                           | 独占文件系统、数据库、密钥、更新器与平台 API，渲染层不能直接接触这些能力                 |
| 预加载与共享契约 | `electron/preload/`、`shared/`             | `contextBridge`、TypeScript                                     | 通过收窄的 `window.api` 暴露桥接能力；跨进程类型、默认值和工具集中共享，避免双份协议漂移 |
| 渲染层           | `src/`                                     | Vue 3、TypeScript、Pinia、UnoCSS、electron-vite                 | 负责界面、交互与展示状态；组件化渲染与成熟的状态管理便于快速迭代复杂播放页和设置页       |
| 独立歌词窗口     | `windows/`                                 | Vue、共享同步 composable                                        | 桌面歌词、灵动岛、任务栏歌词独立成窗；共享同步与选行逻辑，避免每个窗口各写一套时间与状态 |
| Rust 原生模块    | `native/`                                  | Rust、NAPI-RS、FFmpeg、AutoMix worker、OpenCC                   | 音频解码/播放、FFT、系统媒体控制、任务栏与缩略图渲染等性能或系统相关职责放在原生层       |
| 构建与质量工具   | `scripts/`、`.github/workflows/`、配置文件 | pnpm 12、Node.js 24、electron-builder、Vitest、Node test、Cargo | 统一包管理、打包与验证；Rust workspace 有独立测试，CI 拆分为测试、分支构建与手动正式发布 |

```mermaid
flowchart TB
  subgraph Renderer["渲染进程（src/）"]
    UI["Vue 3 视图 / Pinia store / player 服务"]
  end

  subgraph Windows["独立歌词窗口（windows/）"]
    LyricWindows["桌面歌词 / 灵动岛 / 任务栏歌词"]
  end

  subgraph Main["Electron 主进程"]
    Services["IPC、服务、SQLite、平台 API、更新器、歌词预览与试听会话"]
  end

  subgraph Native["Rust 工作区（native/）"]
    Crates["audio-engine、audio-capture、media-ctrl、taskbar-lyric、taskbar-thumbnail、automix-worker、opencc"]
  end

  UI -->|"window.api（preload contextBridge）"| Services
  LyricWindows -->|"共享同步协议"| Services
  Services -->|"NAPI-RS / 原生调用"| Crates
```

## 进程与模块边界

### Electron 主进程

- 入口为 `electron/main/index.ts`。`electron/main/ipc/` 定义跨进程通道并校验边界输入，`electron/main/services/` 承载业务服务，`electron/main/apis/` 适配第三方平台，`electron/main/database/` 管理 SQLite，路径集中在 `electron/main/utils/paths.ts`，日志使用 `@main/utils/logger` 的 scoped logger。
- 平台登录、凭据解密与原生会话都留在主进程；渲染层只通过 preload 暴露的 API 操作。
- 本分支在主线新增的歌词相关服务包括：来源搜索与候选整理、版本缓存与托管歌词、歌词偏好与版本偏移、独立试听；发布相关逻辑集中在 `electron/main/services/updater.ts`。
- 流媒体目录若有自己的 `AGENTS.md` 等局部规则，改动前先读取；上游规则仍适用于本分支。

### 预加载与共享层

- `electron/preload/index.ts` 通过 `window.api` 暴露最小能力面。推送事件统一使用 preload 的 `subscribe` 辅助：每个退订只移除自己的处理器；只有明确单消费者通道才做通道级清理。
- `shared/types` 保持 IPC 载荷、返回值与 UI 类型一致；`shared/defaults` 放默认值，`shared/utils` 放跨进程纯工具，`shared/types/platform` 定义 `NCM`、`QM`、`KG` 别名与平台判断。
- 时间单位约定：TypeScript 层统一毫秒；Rust 音频引擎内部使用秒，只在 `electron/main/ipc/player.ts` 等 IPC 边界转换。

### 渲染层

- 入口 `src/main.ts` → `src/App.vue`，路由与布局在 `src/layouts/`、`src/router/`、`src/pages/`。`src/components/` 存放界面组件，`src/stores/` 管理设置、状态与媒体数据，`src/core/`、`src/services/` 负责播放与外围能力。
- 低频播放 UI 状态放 Pinia status；逐帧时间读取走 `src/services/playback.ts`，避免把高频时钟写进响应式 store。RAF、canvas 与高频推送在隐藏时停止，低频率状态与曲目事件仍送达隐藏窗口。
- 设置以 `src/settings/schema.ts` 和 `src/settings/categories/` 为定义入口，默认值与迁移在 `src/stores/settings.ts`，类型在 `src/types/settings.ts`，中英文文案在 `src/i18n/locales/`。`system.*` 绑定经由主进程配置。

#### 歌词相关模块

| 模块                                                            | 职责                                                                                                                         |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `src/utils/lyric/`                                              | 解析适配、时间戳与序列化、对唱规则、重叠对齐、中文发音过滤、简繁/非标准汉字转换、创作者信息、复制与海报等纯逻辑及对应单测    |
| `src/stores/media.ts`                                           | 从原始歌词输入生成展示副本，依次执行语言识别、发音过滤与简繁转换，再通过播放状态同步到全部歌词窗口；用代次丢弃迟到的异步结果 |
| `src/components/player/Lyrics/index.vue`                        | 引擎统一入口，向 AMLL 与默认引擎转发歌词、时钟、定位、冻结、恢复与首次布局事件                                               |
| `src/components/player/Lyrics/AMLLLyrics.vue`、`amll-player.ts` | AMLL 展示副本、私有 Hook 写入与时间线/布局适配                                                                               |
| `src/components/player/Lyrics/DefaultLyrics.vue`                | 默认 `lyric-dom` 引擎适配、发音提升、设置热切换与冻结缓冲                                                                    |
| `src/components/modals/`、`src/components/lyrics/`              | 歌词管理、来源搜索、导入/编辑、版本预览、封面选择、复制等交互界面                                                            |
| `src/components/player/FullPlayer/`                             | 全屏播放页入口、AM/SPAM/经典/全屏封面/全屏歌词布局、队列、控件、共享操作与背景适配                                           |
| `src/modules/apple-music-background/`                           | 与 Vue/Pinia/IPC 解耦的 AM 风格 WebGL2 动态背景实现                                                                          |

### 独立歌词窗口

`windows/desktop-lyric/`、`windows/dynamic-island/`、`windows/taskbar-lyric/` 分别承载桌面歌词、灵动岛与 Windows 任务栏歌词；共同的同步与选行逻辑位于 `windows/shared/`。设备延迟与单曲/版本偏移在展示时间换算中统一生效，窗口隐藏时停止动画循环并释放订阅。

### Rust 原生工作区

`Cargo.toml` 的成员覆盖 `audio-engine`、`audio-capture`、`media-ctrl`、`taskbar-lyric`、`taskbar-thumbnail`、`automix-worker` 与 `opencc`。`native/audio-engine` 负责 FFmpeg 解码、播放、FFT 与封面提取；系统媒体控制、任务栏渲染、AutoMix 计算等各自独立成 crate。NAPI 绑定的构建由 `scripts/build-native.ts` 驱动，测试与 Linux 依赖见 `.github/workflows/test.yml` 及 `native/audio-engine/README.md`。

## 关键数据流与约束

### 播放与时间

1. 音频引擎与队列/音源服务运行在主进程及 Rust 层；状态以低频方式同步到 renderer 的 Pinia store。
2. 渲染层对逐帧进度的需求直接读取 `src/services/playback.ts`，不触发整个组件树的响应式更新。
3. 桌面歌词、灵动岛、任务栏歌词通过共享同步逻辑消费时间与曲目状态；隐藏窗口不接收 `position`、`fftData`、`position-sync` 等高频率广播。
4. 歌词展示时间使用 `max(0, 原始播放位置 + 单曲歌词偏移 - 设备延迟 × 播放速度)`；设备延迟按输出设备独立保存，版本偏移按歌词版本独立保存，两者不等同于来源文件里的 `[offset:]`。

### 歌词处理管线

```text
内置/在线/托管来源与逐曲偏好
  → 来源候选与精确身份解析
  → lyric-kit + 本地适配层解析 / 规范化
  → 文本型展示副本（media store）
  → 中文发音过滤、简繁/非标准汉字转换
  → AMLL 或默认 lyric-dom 引擎
  → 主播放器、预览、桌面歌词、灵动岛、任务栏歌词
```

- 原始解析结果与源歌词文件只读。发音过滤、简繁转换、注音切换与引擎发音提升都只处理展示副本；关闭功能或切歌时从原始输入恢复。
- 确认版本、固定版本、纯音乐标记与来源优先级在加载/刷新时统一生效；固定版本无效时不静默回退其他来源。
- 版本偏移不写入源文件或导出文本。独立试听拥有自己的 `AudioPlayer` 会话，不进入主队列、主播放统计、SMTC 或流媒体上报；主播放恢复权只在同一实例仍暂停于原位时生效。
- 歌词来源搜索按需执行单一来源分支，候选与正文懒加载；关闭面板或切歌释放候选与订阅。详细契约见 [歌词版本管理与独立试听](./docs/engineering/lyric-manager.md)。

### 歌词渲染

- AMLL 与默认 `lyric-dom` 都通过 pnpm 补丁扩展私有 Hook，补丁登记在 `pnpm-workspace.yaml` 并由锁文件记录 hash。私有协议不是上游稳定 API，升级必须重新核对。
- 双引擎共享显示数据与设置语义：独立计算逐词发音进度、跨词连续渐变、作者空格与强制音节分隔、发音提升、同亮主行上限（2/3 行）与重叠动态对齐；实际 DOM、动画与布局实现留在各自引擎。
- 修改 Hook 或适配层前必读 [AMLL 与歌词解析约束](./docs/engineering/amll-hooks.md) 与 [默认歌词渲染器 Hook 约束](./docs/engineering/lyric-dom-hooks.md)。

### 中文发音过滤

- 原歌词翻译与发音增强已按 [DECISIONS.md](./DECISIONS.md) 的 D-014 暂时移除，不在当前管线中。
- 中文发音隐藏是媒体 store 内的保守启发式过滤，仅在能确认为普通话读音时移除，保留粤语、日语、韩语与不确定读音；`pinyin-pro` 动态导入。
- 细节见 [中文发音隐藏维护说明](./docs/engineering/pronunciation-filter.md)。

### 全屏播放页与背景

- `FullPlayer/index.vue` 负责面板进入/退出与共享封面过渡；`layouts/` 下 AM、SPAM、经典、全屏封面与全屏歌词布局共享队列、数据、品质标签与操作组件。
- 播放页前景混合通过 `data-player-blend`、CSS 自定义属性与组件级 `mix-blend-mode` 完成；队列顶栏与列表分别合成，避免父层透明度隔离破坏混合。Plus Lighter 使用统一白色前景与可调强度。
- AM 风格动态背景是独立的 TypeScript/WebGL2 模块，只能通过 `FullPlayer/AppleMusicBackground.vue` 接入。它限制输出像素、CPU/GPU 封面与 GPU 对象数量，隐藏或卸载时停止 RAF 并释放 GPU 资源；详细约束与许可证检查见 [AM 风格动态背景维护说明](./docs/engineering/apple-music-background.md)。

### 发布与更新

- `.github/workflows/test.yml` 负责单元测试与原生模块测试，可在分支 push、PR 与 `workflow_call` 时运行；`dev.yml` 在 `feat/lyrics-manager-dev` 的相关路径 push 时调用 `packages.yml` 生成 CI 预发布；`release.yml` 仅支持手动 `workflow_dispatch`，先测试再发布正式版；`mac.yml` 提供独立的 macOS 手动补包。
- 本分支更新器支持 `stable`（本分支正式版）、`ci`（CI 构建版）与 `upstream`（上游正式版）三条通道。`electron/main/services/updater.ts` 按通道匹配 tag、预发布标记与资源资格，读 GitHub Releases 分页并按 `published_at` 精确选版；当前通道没有发布时返回“已是最新”，不依赖 `/latest`。
- 更新说明读取 Release 正文；CI 预发布说明包含不稳定提示、本次新增提交与比较链接。更新器在空闲时才应用通道与 feed，切换通道或并发检查时用代次丢弃旧结果。

## 数据与状态所有权

- **主进程 SQLite 与文件**：本地播放列表、下载记录、歌词偏好/缓存/托管歌词/版本偏移、播放统计；路径经 `paths.ts` 统一管理。主进程数据是持久化事实来源。
- **渲染层内存**：当前曲目详情、播放状态、歌词展示副本与 UI 状态。媒体 store 只长期保留 `track` 与 `activeLyric`，不把整个歌词库或跨歌曲候选缓存放进响应式对象。
- **缓存**：模块级缓存必须有容量上限与淘汰规则，遵守各自服务上限。用户封面、日志与临时夹具不提交仓库。
- **权限与隐私**：API 密钥、平台凭据只在主进程解密；渲染层和日志不保存明文凭据。
- **资源观测**：涉及渲染、缓存或 IPC 的改动，在相同条件下比较修改前后 `app.getAppMetrics()` 样本；主进程在启动 60 秒及之后每 10 分钟记录指标。单次或隐藏夹具的样本不能推断整机或长期内存表现。

## 延伸阅读

- 歌词 Hook、解析与对唱规则：[amll-hooks.md](./docs/engineering/amll-hooks.md)、[lyric-dom-hooks.md](./docs/engineering/lyric-dom-hooks.md)
- 来源、版本、偏移与试听：[lyric-manager.md](./docs/engineering/lyric-manager.md)
- 中文发音过滤：[pronunciation-filter.md](./docs/engineering/pronunciation-filter.md)
- 动态背景移植：[apple-music-background.md](./docs/engineering/apple-music-background.md)
- 面向用户的文档与使用指南：[docs/guide.md](./docs/guide.md) / [docs/en/guide.md](./docs/en/guide.md)
