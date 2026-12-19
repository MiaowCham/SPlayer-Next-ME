---
title: 分支开发
---

# 分支开发

本分类面向 SPlayer Next ME 的维护者与协作 AI，说明本分支的开发方式、项目记忆的位置，以及让代码与文档一起演进的操作建议。

本分支基于上游 [SPlayer-Dev/SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next) 二次开发，默认开发分支为 `feat/lyrics-manager-dev`。播放器底座沿用上游，分支改动集中在歌词全流程、双歌词引擎、全屏播放页与背景、设置与播控、分通道发布等方面。

## 文档地图

| 文档                     | 站点入口                                       | 用途                                                                             |
| ------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------- |
| `AGENTS.md`              | [项目规范](/engineering/agents)                | 完整的长期项目记忆：开发规范、技术约束、项目结构、验证要求与文档入口             |
| `ARCHITECTURE.md`        | [架构设计](/engineering/architecture)          | 架构、技术选型与关键数据流                                                       |
| `DECISIONS.md`           | [设计决策](/engineering/decisions)             | 已确定的设计取舍、被否决方案与原因；新决定追加并注明取代关系                     |
| `THIRD_PARTY_NOTICES.md` | [第三方声明](/engineering/third-party-notices) | 第三方代码与依赖的来源、修改与许可证说明                                         |
| `docs/engineering/`      | 本分类                                         | 歌词 Hook、歌词版本管理与试听、中文发音过滤、AM 风格背景等专题维护约束           |
| `docs/`、`docs/en/`      | 站内用户文档                                   | 面向用户的使用、下载、插件与协议说明；中英文页面尽量同步维护                     |
| `plans/`                 | 不进入站点与 Git                               | 仅本地保留的进度、待办、验收清单与临时计划（`PROGRESS.md` / `TODO.md` 禁止提交） |

### 专题维护文档

- [AMLL 私有 Hook 与上游同步维护](/engineering/amll-hooks)
- [默认歌词渲染器 Hook 维护](/engineering/lyric-dom-hooks)
- [歌词版本管理与独立试听](/engineering/lyric-manager)
- [中文发音隐藏维护说明](/engineering/pronunciation-filter)
- [AM 风格动态背景维护说明](/engineering/apple-music-background)

## 根目录文档如何显示在站点中

根目录文档是唯一事实来源，站点中的对应页面由 [rootDocs.ts](https://github.com/MiaowCham/SPlayer-Next-ME/blob/feat/lyrics-manager-dev/docs/.vitepress/plugins/rootDocs.ts) 自动同步，不需要手动复制：

- 读取站点配置时会先同步 `AGENTS.md`、`ARCHITECTURE.md`、`DECISIONS.md`、`THIRD_PARTY_NOTICES.md` 到 `docs/engineering/` 下的镜像页面（分别是 `agents.md`、`architecture.md`、`decisions.md`、`third-party-notices.md`）。
- `pnpm docs:dev` 运行时插件会监听这四个根文件，修改后自动重新同步并刷新页面；`pnpm docs:build` 每次读取最新的根文件内容。
- 镜像页面已加入 `.gitignore` 且关闭编辑链接；请只修改根目录源文件，不要直接编辑生成页面。
- 根文档中的链接会自动改写：文档站已有的页面指向对应站点路由，仓库中的其他源码或文件指向本分支 GitHub 地址。
- 站点首页是经过排版的项目介绍，`CLAUDE.md` 只作为 `AGENTS.md` 的入口，因此两者不生成镜像页。

## AI 辅助开发建议

### 1. 先通读项目记忆与相关文档

要求协作 AI 在动手前**完整阅读 `AGENTS.md`**，再按任务范围继续阅读 `ARCHITECTURE.md`、`DECISIONS.md` 和对应的 `docs/engineering/` 专题文档、相关用户文档与测试。不要只依赖 README 的摘要、旧对话或未经验证的记忆开始修改。

可以把下面的提示词放在任务说明或仓库提示文件中：

```text
在修改前，请完整阅读仓库根目录的 AGENTS.md，并阅读与本任务相关的 ARCHITECTURE.md、
DECISIONS.md、docs/engineering/ 专题文档和 docs/ 用户文档。先列出你必须遵守的约束、
当前实现与文档是否一致、需要同步维护的文档，再开始修改。
```

### 2. 对齐现状、范围与边界

- 先检查当前工作区和相关源码、测试，确认哪些功能已实现、哪些被暂停或移除、哪些仍只是计划；不要凭印象补写不存在的功能或把已移除的能力写回文档与代码。
- 遵守 `AGENTS.md` 的进程边界、设置定义、IPC 订阅、缓存上限与平台简称约定；第三方平台在 UI、注释、文档和提交摘要中使用 `NCM`、`QM`、`KG`、`AM`。
- 依赖补丁（AMLL、`lyric-dom`、`lyric-kit`）必须通过 `pnpm patch` / `pnpm patch-commit` 维护，不手改生成的补丁 hunk 或 hash。

### 3. 在约束内实现并验证

- 先选择改动范围最小的方案，避免顺手重构无关模块；涉及歌词展示的改动保持原始歌词、时间与源文件只读，只修改展示副本。
- 按变更类型运行对应检查：TypeScript / Vue 改动运行 `pnpm typecheck`、`pnpm lint` 与相关测试；Rust 改动运行受影响 crate 测试与 `pnpm build:native --dev`；文档站改动运行 `pnpm docs:build` 与 Prettier。
- 回报实际执行的检查与平台，明确未覆盖的部分；不在文档中写入未经当前验证的测试数字或“保证无回归”的结论。

### 4. 同步维护分支文档

代码或行为改变时，在同一个改动中更新对应文档，不要让文档滞后：

- 架构、模块边界或关键数据流变化 → 更新 [ARCHITECTURE.md](/engineering/architecture)。
- 新的长期设计取舍、被否决的方案或功能暂停/移除 → 在 [DECISIONS.md](/engineering/decisions) 追加决策，注明取代的旧条目，不静默改写历史。
- 模块级技术约束、升级步骤或回归要求 → 更新对应的 `docs/engineering/` 专题文档。
- 面向用户的功能、操作路径、下载通道或设置变化 → 同步更新 `docs/` 与 `docs/en/` 对应页面。
- 公共功能、安装要求或脚本变化 → 同步更新 `README.md` 与 `README.en-US.md`。
- 协议、免责声明与隐私政策原件保持不变，分支解释写在独立的 [分支注释](/fork-notes) 中；已移除的功能不要继续作为当前功能宣传。

### 5. 计划放本地，长期事实进入追踪文档

- 临时设计、当前进度、验收记录与下一步计划放入本地 `plans/PROGRESS.md` 或 `plans/TODO.md`；该目录已被 `.gitignore` 忽略，禁止 `git add -f` 或提交。
- 收尾前把可长期复用的约束提炼进根目录文档或 `docs/engineering/`；实际代码改动由 Git 历史记录，提交标题保持 `<type>: <中文摘要>` 的单行 Conventional Commit 格式。
- 提交前自检：相关文档是否已同步、链接是否可访问、是否误把本地计划或生成文件加入暂存区，以及格式化是否只影响本次改动范围。
