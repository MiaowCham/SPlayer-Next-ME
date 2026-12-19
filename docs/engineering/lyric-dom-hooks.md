# 默认歌词渲染器私有 Hook 维护

## 版本与入口

默认引擎依赖 `lyric-dom`，适配层为 `src/components/player/Lyrics/DefaultLyrics.vue`，统一入口为 `src/components/player/Lyrics/index.vue`。补丁为 `patches/lyric-dom@*.patch`，在 `pnpm-workspace.yaml` 登记并由锁文件记录补丁 hash；依赖只发布 ESM 运行时，没有需要同步修改的 CommonJS 入口。AMLL 的协议单独维护在 [amll-hooks.md](./amll-hooks.md)。

新增和升级补丁必须使用 `pnpm patch lyric-dom@实际版本` 与 `pnpm patch-commit`，同时检查 `dist/index.mjs`、`dist/index.d.mts`、`dist/style.css`，不能手改补丁 hunk 或 hash。

## 扩展清单

| 接口                                  | 写入位置                                                | 消费位置与约束                                                                |
| ------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `independentWordRomanizationProgress` | 统一入口转发共用设置，DefaultLyrics 初始化与 watch 更新 | RendererConfig、DEFAULTS、LyricRenderer.applyConfig、measureAndApplyWordMasks |
| `preserveWordSpacing`                 | 发音提升生成的展示副本                                  | buildWordSpans 保留音节内部空格，词边界空白放在遮罩外                         |
| `isLineLyric`                         | 强制逐句发音提升                                        | buildLineElements 选择逐句静态层，不生成伪逐字时间                            |
| `swapTranslationPronunciation`        | DefaultLyrics 配置                                      | appendSubs 交换副行顺序                                                       |
| `floatAnimationIntensity`             | DefaultLyrics 配置                                      | createFloatAnimation 消费五档上浮幅度                                         |
| `disableCjkEmphasis`                  | DefaultLyrics 配置                                      | shouldEmphasize / shouldChunkEmphasize 排除 CJK 强调                          |
| `raiseAlignPositionOnOverlap`         | DefaultLyrics 配置                                      | 重叠主行动态抬高及锚点交接                                                    |
| `prepareTimeline` / `resolveOverlap`  | DefaultLyrics 配置                                      | 限制同亮主行数，并按高亮组实测尺寸计算重叠锚点                                |
| `scrollToTime`                        | 父组件定位或跳转                                        | 恢复跟随并同步上游时间线                                                      |

这些接口是本分支对依赖的扩展，不代表上游稳定公开 API。`showRuby`、`showWordRomanization`、`showRomanization` 继续使用上游接口，互不充当总开关。

## 逐词发音 DOM 与左对齐

普通词为 `.lp-word-roman > .lp-word-text + .lp-roman-word`，强调词为 `.lp-emp-wrapper.lp-word-roman > .lp-emp-chars + .lp-roman-word`。ruby 属于正文层；没有发音的词保留不换行空格及正文，不借用相邻词发音。

逐词发音统一采用 `text-align: left` 与 `align-items: flex-start`，首词、后续词、强调词和换行后的词保持相同规则。发音提升后 `.lp-word-text` 承载发音，`.lp-roman-word` 承载原文。Hook 按显示层处理，无需交换字段或再复制一套歌词时间。强制逐句模式没有逐词发音层，因此不生成独立逐词遮罩。

## 独立计算发音进度

共用设置为 `lyric.independentWordRomanizationProgress`，默认关闭。歌词设置中的同一开关同时控制 AMLL 和默认引擎，逐词发音关闭时禁用该选项。

关闭时保留上游的词容器遮罩；开启后移除父词容器遮罩，分别在正文与发音层建立遮罩。两层不能嵌套遮罩，否则较窄的祖先遮罩会再次裁掉较宽层。普通词和强调词都必须走此路径，强调字符动画及逐词上浮仍由原控制器持有。

`measureAndApplyWordMasks` 为本次测量构造临时的两层目标，先批量读取尺寸，再写入遮罩样式。各层内容宽度为 `clientWidth` 减左右 padding，内容高度减上下 padding，CSS 词间间距和用于绘制的 padding 不进入推进距离。层内保留 1em 绘制留白，用负 margin 抵消排版占位，避免截断 ruby、上浮和强调辉光。

每层的遮罩尺寸和速度分别按该层宽高计算，仍共用原词起止时间、行级 `--t`、上游渐变参数。同一视觉行时间连续的词共用移动的渐变中心，按时间分段累加各词的位移，每层只保留可进入当前遮罩的相邻段。换行、时间间断或宽度为零时停止串联。发音副行保留源分词，强调和普通词统一使用纵向 flex 布局。

## 定位、重叠与复制

全屏播放页的两套引擎按曲目来源与 ID 隔离实例。切歌时清除进度条预览时间，等曲目和歌词加载完成后，以新曲展示时间初始化。播放开始、首轮布局完成且歌词可见后，延迟 80ms 主动定位一次。点击歌词跳转会取消待执行的定位。

- 对齐比例不高于 40% 时按顶部锚点定位，其余位置按中心定位；重叠持续至少 500ms 时，抬高开关可调整锚点。
- 同亮主行上限为两行或三行，由共享的 `limitOverlap` 截短渲染时间轴；重叠定位依据实际行高、间距、展开的背景行高度与第三行可用空间计算，优先保证第二行完整显示。
- 整组能放下时，按剩余高度为顶部 10% 和底部 25% 的渐隐区预留空间，在可读范围内尽量保持第二行对齐。
- 点击歌词调用 `scrollToTime(timeMs, false)` 保留弹簧滚动；显式定位仍可立即跳转。普通播放和强制跟随各自走对应入口，不增加额外 RAF 或尺寸缓存。
- 复制当前主句或背景声时只排除 `.lp-roman-word`，译文通过 `.lp-trans` 标识，不能把注音或发音副行混入正文。

## 更新与释放

- `applyConfig` 热切换 root 的 `.lp-independent-word-masks`，原地重测，保留词节点身份
- 关闭时移除子层 mask 样式并恢复父遮罩，不能同时保留两套遮罩
- 重建歌词、显示开关、渐变宽度、水平对齐、容器和字体尺寸变化均重测各层
- `setCurrentTime`、`scrollToTime` 和行级 `--t` 继续负责播放与正反跳转，不新增定时器
- 冻结与恢复继续使用上游循环和 `ResizeObserver`，隐藏时不增加后台更新
- 测量临时数组不跨歌曲保存；销毁移除 root Hook class，随原 DOM、观察器和动画一起释放

## 适配层对齐

升级适配层时还需保留以下与 AMLL 对齐的行为：

| 适配行为         | 默认引擎处理                                                    | 维护约束                                                                            |
| ---------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 逐词发音额外间距 | `DefaultLyrics.vue` 根节点设置 `--lp-word-roman-gap: 0em`       | 只覆盖发音容器默认 `.3em` margin，不清除正文、发音内部或作者显式空格                |
| 强制定位         | `setCurrentTime(time, true)` 转到 `renderer.scrollToTime(time)` | 必须恢复用户滚动后的歌词跟随，不能丢弃第二个参数                                    |
| 逐词发音开关     | `showWordRomanization` 加入展示副本的重建依赖                   | 关闭后必须恢复原正文，再开启仍可从原始 `LyricLine` 提升，不能在上一次提升结果上加工 |
| 提升优先级       | `promoteDefaultPronunciation` 接收逐词与逐行可见性              | 仅提升允许显示的发音，逐词与逐行开关不能互相代替                                    |
| 强制逐句模式     | 与 AMLL 共用 `shouldForceAmlLinePronunciationMode` 判定         | 原歌词中有逐词发音时不强制整首折叠，保留词时间；没有逐词发音时才允许逐句提升        |

五档上浮、CJK 强调开关、重叠主行抬高、副行交换、ruby、独立遮罩与冻结缓冲继续沿用已有消费者。关闭逐词发音或切回原文时同样从原始展示副本重建，不能沿用上一次提升结果。

## 升级验证

升级时核对上述类名、两层父子关系、`applyConfig` 和所有 `measureAndApplyWordMasks` 调用点。保留默认值、声明、热切换、dispose 清理与 CSS 留白规则，不能只修改适配层参数。

回归文件：

- `DefaultLyrics.spec.ts`：共用开关传递、发音提升与还原、原始数据不变
- `engine/independent-pronunciation.spec.ts`：普通/强调双层尺寸、缺失发音、暂停与冻结热切换、重测、销毁

另用真实 Electron 检查宽发音/窄正文、ruby、正反跳转、遮罩切换及布局，按 [AGENTS.md](/engineering/agents) 记录同尺寸基线的 `app.getAppMetrics()` 样本，最后检查 DOM 和动画归零。单元测试的模拟尺寸不能当作浏览器测量结果；历史测试数字只属于对应代码版本，不代表当前验收结论。
