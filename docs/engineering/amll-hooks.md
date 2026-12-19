# 歌词私有 Hook 与上游同步维护

本文记录 AMLL 渲染适配、歌词解析与导出以及升级时需要保持的长期约束。默认引擎见 [lyric-dom-hooks.md](./lyric-dom-hooks.md)，歌词来源、版本与试听约定见 [lyric-manager.md](./lyric-manager.md)。

## 依赖与补丁

- 依赖版本与补丁登记以 `package.json`、`pnpm-workspace.yaml` 和锁文件为准；AMLL、`lyric-dom`、`lyric-kit` 均通过 pnpm 补丁维护。
- 补丁必须由 `pnpm patch <包名>@实际版本` 与 `pnpm patch-commit` 生成。锁文件记录补丁 hash，不手工修改 hunk 或 hash，也不要把补丁文件按普通源码格式化。
- 升级时先确认新版本仍有对应的私有字段、DOM 类名和构造参数；不能继续套用已删除版本的内部 API。
- AMLL 的样式 Hook 使用 `data-amll-role` 定位歌词行、主歌词、翻译和音译。逐字遮罩由当前歌词时间驱动；重新进入视口的行以当前时间重建遮罩，播放和暂停不会批量恢复旧遮罩动画。

## AMLL 私有协议

逐字副行使用 `FmKaba_romanWord`。升级 core 时应核对该类名及强调词的子元素留白规则。普通词与强调词的副行均应为零内边距、顶部外边距 0.2em，否则放大发音后主行会错位。分别检查独立遮罩开启和关闭的情况。

Hook 由 `AMLLLyrics.vue` 的展示副本写入，不是 AMLL 的公开设置。Core 实例使用 `shallowRef`，保留挂载、异步等待与卸载之间的身份校验。

| Hook                                                               | 消费位置与约束                                                                                       |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `__amllIndependentRomanWordMask` / `__amllIndependentMainWordMask` | `LyricLineEl.createWord` 建立正文和发音的兄弟遮罩，`updateMaskImageSync` 按各层实际尺寸建立 animator |
| `__amllSkipWhitespaceSplit`                                        | `normalizeSpaces` 跳过空格折叠，分词器保留音节内部空格、原始时间，边界留白只参与排版                 |
| `__amllDisableWordHighlight`                                       | 重建遮罩时先释放旧 animator，再跳过新遮罩，不影响词容器的布局                                        |
| `__amllDisableEmphasize`                                           | `buildWord` 关闭强调判断与字符动画                                                                   |
| `__amllDisableCjkEmphasis`                                         | `buildWord` 排除 CJK 词的强调，保留其他词的判断                                                      |
| `__amllFloatAnimationIntensity`                                    | `createFloatAnimation` 应用五档位移，背景行仍按上游规则加倍                                          |
| `__amllAdvanceOverlapAnchor`                                       | 时间线控制器在首行结束、其余行仍播放时清理旧高亮并交接锚点                                           |

ESM 与 CommonJS 的消费方法必须保持一致；CommonJS 另修复了 structured-clone 默认导出被重复包装的问题，回归测试需实际构造两个入口的播放器。

### DOM 与动画所有权

- `mainElement` 保留上游布局、换行、上浮与强调职责，不直接承载独立遮罩
- `mainMaskElement` 包含正文和 ruby；发音容器内的 `romanMaskElement` 与其互不嵌套
- 缺失发音用不换行空格保留行高，正文不得被清空；提升发音后不能再次交换正文和发音
- 两层分别扣除 padding 测量文字尺寸，复用上游连续时间轴、ruby 分段和渐变尾部
- 独立模式只创建两个 animator，由一个行级组合对象统一转发播放、暂停、跳转与释放
- 组合对象随行销毁；不增加动画循环、跨歌曲尺寸缓存或长期持有的歌词详情
- 遮罩四边保留 1em 绘制空间，用负边距抵消排版占位；行级关闭 paint containment，视口仍裁切滚动内容

### 重叠对齐与间奏

`amll-player.ts` 读取受保护的 `timelineController.getSnapshot()`，在同一帧消费 `highlightedGroups`，不能保存快照引用，也不能继续访问已删除的 `timelineState`。高度通过 `getLineHeight()` 获取，与上游布局计算器一致。

同亮主行上限由 `limitOverlap` 截短渲染时间轴（两行或三行），不修改源歌词；重叠锚点由 `getOverlapAlignPosition` 根据高亮主行组的实测高度、间距与重叠时长计算，第三行仅在空间允许时预留位置。首行退出后由时间线生成清理差异，把锚点交给仍在播放的主行；关闭抬高设置时恢复上游高亮保留规则。

对齐 setter 会主动刷新布局，适配层缓存最终位置，避免每次进度推送重复设置。显式调用 `calcLayout` 必须传入 `LayoutReason`，锚点使用 `LayoutAlignAnchor`。间奏以 `anchorLineIndex + 1` 插槽为基准，圆点在插槽内上下等距。顶部和底部锚点通过调整整组布局偏移对齐可见圆点。

## 默认引擎迁移

默认引擎已采用上游 `lyric-dom`，旧的本地引擎实现及样式已移除。逐词发音、独立遮罩及扩展接口单独维护在 [lyric-dom-hooks.md](./lyric-dom-hooks.md)，升级默认引擎时必须一并核对。

`DefaultLyrics.vue` 负责发音提升、逐行发音回退、设置切换与冻结期间的数据缓冲；`Lyrics/index.vue` 统一转发两套引擎的定位、冻结、恢复和首次布局完成事件。

旧的发音总开关与 AMLL 分项在配置恢复时迁移为上游的独立逐行/逐词开关，迁移后删除旧字段，避免不可见的旧配置阻止显示。发音提升逐句检查作者空格；等价原文优先复用，没有显式排版的 CJK 音节才自动补空格。`forceSyllableSpacing` 默认关闭，开启后忽略作者的音节分隔，但不拆分音节内部文字或时间。两套引擎都必须从原歌词重建，暂停时切换、关闭设置后恢复作者空格。

## 解析、导出与歌词来源

标准 LRC、QRC、YRC、KRC、LyS、SRT、ASS 使用 `lyric-kit` 的解析器。本地适配层保留 LRCN / LNT / LQE、逐行 TTML 格式优先级、译文语言回退和发音语义。TTML 解析继续使用 `shared/utils/ttml.ts` 规范化的本分支规则，保留显式空格、粤语标签及编辑器原始/美化页签的往返行为。

`lyric-kit` 补丁扩展声明中的语言集合，允许传递 `yue / und-Hani`，并修正逐字发音对齐时的空白词占用与结束边界误配，不改写运行时的语言判断。应用展示仍采用本分支的保守语言识别与中文发音过滤。

标准格式下载使用上游往返序列化，保留辅助行类型、毫秒时间和词间空隙；已有 TTML 原文直接保留，避免丢失元数据与样式。扩展格式先经本地适配层解析再导出。

在线歌词候选立即展示，后续候选只升级格式；TTML 后台升级按加载代次去重。逐曲来源首选项、手动管理歌词和搜索覆盖继续生效，显式平台选择不被后台 TTML 覆盖。异步拼音过滤期间以有效原始歌词状态判断解析是否成功，不能只看暂时为空的展示数组。

格式化 TTML 缺少合法空格时，手动单曲导入允许确认继续，批量导入集中提示；本地词库自动匹配跳过该文件并尝试下一候选。多 ID 索引和同 ID 多文件回退同时保留。

## QRC 音译与辅助行

- 外部音译不取容差内遇到的第一条主行；`pairTranslationByType` 按较近行首选择，同行首参考结束时间，跳过无意义辅助行并为下一条更精确的辅助行保留位置。
- 正文与发音格式独立识别，不能把正文的 QRC/LRC 格式直接赋给音译；已有缓存读取时修正音译格式，无需清空整个歌词缓存。
- 逐行 LRC 发音仅作为副行展示，不拆成伪造的逐字时间；音译源没有提供的音节保持为空，不复制相邻发音或生成拼音。
- 空白、版权提示等无意义辅助行不占用主行；背景行仍通过所属主行独立配对。对齐时跳过纯空白正文与音译词，结束边界附近开始的音节留给下一字。
- QRC 音译采用单调一对一最优配对：先最大化配对数量，再最小化起点距离，最后用结束时间打破平局；分治回溯只保留线性空间，密集且统一提前的正常辅助行不能被单条精确命中挤掉。

## TTML 与 LRCN 对唱规则

按用户确认，两种解析器统一采用 LRCN 的顺序规则，共用 `src/utils/lyric/duet.ts`。TTML 元数据仅提供 Agent 类型，不再把第一个 `person` 固定为主唱。

| 行为         | 统一规则                                    |
| ------------ | ------------------------------------------- |
| 首个普通声部 | Agent 为 `v2` 时右侧，否则左侧              |
| 后续普通声部 | 与上一普通 Agent 相同时保持方向，变化时翻转 |
| `group`      | 非对唱，不更新上一普通声部状态              |
| `other`      | 固定对唱，不更新上一普通声部状态            |
| 缺省 Agent   | 以 `undefined` 参与比较，可能导致翻转       |
| 背景行       | 继承所属主行方向，不更新普通声部状态        |

例如 `v1 → v2 → v3 → v1` 在 TTML 与 LRCN 中都为左、右、左、右。每首歌词独立创建方向状态，上一首的声部不会影响下一首。两者最终只保留 `isDuet` 布尔值，没有独立的合唱居中状态；对唱方向不决定高亮时间，多行是否同时播放仍由各行时间范围决定。AMLL 和默认引擎自动水平对齐时，非对唱行通常靠左、对唱行靠右；默认引擎的显式水平对齐设置可以覆盖该布局。

## Git 提交 Hook 与升级验证

上游使用 Husky 与 lint-staged，`prepare` 初始化 `core.hooksPath=.husky/_`。`.husky/pre-commit` 对暂存代码运行 ESLint 修复和 Prettier，文档及配置运行 Prettier。使用项目锁定的 Node 24 与 pnpm 12，不要通过跳过 Hook 完成同步提交。

升级步骤：

1. 拉取上游并记录目标提交，保留合并前的本地特性与可恢复引用
2. 对照实际安装版本、`patchedDependencies` 和锁文件，检查私有字段经过克隆、优化后仍存在
3. 检查 DOM 包含关系、尺寸测量、animator 释放和时间线快照协议
4. 通过 `pnpm patch` 编辑实际版本，再执行 `pnpm patch-commit`；同步 ESM、CommonJS、声明和 CSS
5. 运行 `pnpm typecheck`、`pnpm test`、`pnpm lint` 和 `pnpm exec electron-vite build`
6. 用真实 Electron 检查 ruby、宽窄发音、强调、换行、跳转、暂停与资源销毁；涉及渲染或缓存改动时按 [AGENTS.md](/engineering/agents) 记录同条件内存样本
7. 提交前对全部纳入提交的可格式化文件执行 Prettier，并让提交 Hook 正常运行

回归测试要覆盖正常播放与强制跳转、正反跳转、换歌数据、ruby 与宽窄发音。历史验证数字只代表当时的代码和夹具，不能当作当前版本的验收结论。
