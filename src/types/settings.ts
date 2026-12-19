import type { PaletteAlgorithm } from "@applemusic-like-lyrics/core";
import type { LyricFormat } from "@shared/types/lyrics";

import { DEFAULT_LYRIC_FORMAT_ORDER as DEFAULT_LYRIC_FORMAT_ORDER_SHARED } from "@shared/types/lyrics";
import type { Platform } from "@shared/types/platform";
import type { TransitionPreference } from "@shared/types/player";
import type { TransitionMode } from "@shared/types/automix";
import type { PronunciationOptimization } from "@shared/types/lyricEnhancement";

import type { QualityLevel } from "@/utils/quality";
import type { LyricAlignment } from "lyric-dom";

/** 播放器背景类型 */
export type PlayerBgType = "blur" | "solid" | "animation" | "apple-music" | "apple-music-classic";
/** 流体背景渲染引擎 */
export type PlayerBgRenderer = "mesh" | "isolation" | "titanium";
/** 全屏播放器布局 */
export type PlayerLayout = "classic" | "fullCover" | "fullLyric" | "apple" | "spam";

/**
 * 歌曲播放时间显示格式
 * - current-total: 播放时间 / 总时长
 * - remaining-total: 剩余时间 / 总时长
 * - current-remaining: 播放时间 / 剩余时间
 */
export type TimeFormat = "current-total" | "remaining-total" | "current-remaining";

/**
 * 列表点击播放的行为
 * - current: 仅播放当前
 * - all: 播放全部
 */
export type PlayBehavior = "current" | "all";

/**
 * 上一首按钮行为
 * - always：始终切到上一首
 * - restart：播放中途先回到开头，位于开头附近时再切到上一首
 */
export type PreviousTrackBehavior = "always" | "restart";

/**
 * 歌词来源偏好
 * - auto：智能选择（按打分结果）
 * - Platform（netease / qqmusic / kugou…）：优先该平台
 * - local：仅使用本地（含手动管理）歌词
 * - self：跟随歌曲自身来源平台
 */
export type LyricSourcePreference = Platform | "auto" | "local" | "self";

/** 布局模式 */
export type LayoutMode = "default" | "sidebar-full" | "floating";

/** 歌曲列表样式 */
export type SongListStyle = "comfortable" | "compact";

/** 路由切换动效 */
export type RouteTransition = "none" | "fade" | "slide" | "zoom";

/** 弹簧动画预设 */
export type SpringPreset =
  "default" | "smooth" | "responsive" | "jello" | "heavy" | "noBounce" | "custom";

/** 歌词混合模式 */
export type LyricBlendMode = "normal" | "screen" | "plus-lighter";

/** 歌词与发音同时显示时的大字体内容 */
export type LargerLyricText = "lyrics" | "pronunciation";

/** 中文歌词的字形偏好 */
export type ChineseScriptPreference = "default" | "simplified" | "traditional";

/** 逐字上浮动画强度 */
export type LyricFloatAnimationIntensity = "low" | "medium" | "high" | "very-high" | "extreme";

/** 弹簧预设参数映射 */
export const SPRING_PRESETS: Record<
  Exclude<SpringPreset, "custom">,
  { mass: number; damping: number; stiffness: number }
> = {
  default: { mass: 0.9, damping: 15, stiffness: 90 },
  smooth: { mass: 1.2, damping: 22, stiffness: 80 },
  responsive: { mass: 0.5, damping: 18, stiffness: 150 },
  jello: { mass: 0.6, damping: 8, stiffness: 120 },
  heavy: { mass: 2.0, damping: 25, stiffness: 60 },
  noBounce: { mass: 1.0, damping: 30, stiffness: 100 },
};

/** 可排序的歌词来源（本地文件始终固定在首位） */
export type LyricSourceOrderItem = Platform | "amll" | "localTtml" | "appleMusic";

/** 歌词来源排序：来源偏好为「智能选择」时，按此顺序尝试可用来源 */
export type LyricSourceOrder = LyricSourceOrderItem[];

/** 歌词格式优先级：决定多种格式可用时的选择，以及 TTML 是否覆盖平台主格式 */
export type LyricFormatOrder = LyricFormat[];

/** 默认音源顺序 */
export const DEFAULT_LYRIC_SOURCE_ORDER: LyricSourceOrder = [
  "appleMusic",
  "localTtml",
  "amll",
  "qqmusic",
  "netease",
  "kugou",
];

/** 默认格式优先级 */
export const DEFAULT_LYRIC_FORMAT_ORDER: LyricFormatOrder = [...DEFAULT_LYRIC_FORMAT_ORDER_SHARED];

/** 侧边栏「我的歌单」分组 key（仅显隐，不参与排序） */
export const SIDEBAR_GROUP_MY_PLAYLISTS = "group-my-playlists";

/** 侧边栏「收藏的歌单」分组 key（仅显隐，不参与排序） */
export const SIDEBAR_GROUP_SUBSCRIBED = "group-subscribed";

/** 侧边栏导航分组（匿名分组，可命名；组间以分隔线或分组名区分） */
export interface SidebarNavGroup {
  /** 分组名，空字符串为未命名 */
  name: string;
  /** 是否在侧栏显示分组名 */
  showName: boolean;
  /** 组内导航项 key（路由路径） */
  keys: string[];
}

/** 侧边栏歌单显示顺序（key 为歌单路由路径；空数组为自然顺序） */
export interface SidebarPlaylistOrder {
  /** 我的歌单 - 本地 */
  myLocal: string[];
  /** 我的歌单 - 在线 */
  myOnline: string[];
  /** 收藏的歌单 */
  subscribed: string[];
}

/** 侧边栏导航项默认分组 */
export const DEFAULT_SIDEBAR_NAV_GROUPS: SidebarNavGroup[] = [
  {
    name: "",
    showName: false,
    keys: ["/", "/library", "/artists/local", "/albums/local", "/folders", "/stats"],
  },
  {
    name: "",
    showName: false,
    keys: ["/liked", "/favorites", "/cloud", "/download", "/streaming", "/history"],
  },
];

/** 歌词设置 */
export interface LyricSettings {
  /** 是否使用 AI 补充当前语言缺失的歌词翻译 */
  llmTranslation: boolean;
  /** 发音优化方式 */
  pronunciationOptimization: PronunciationOptimization;
  /** 歌词来源偏好 */
  lyricSourcePreference: LyricSourcePreference;
  /** 音源顺序 */
  lyricSourceOrder: LyricSourceOrder;
  /** 歌词格式优先级 */
  lyricFormatOrder: LyricFormatOrder;
  /** 智能选择是否优先在线 */
  smartPreferOnline: boolean;
  /** 优先使用插件歌词（并发请求，更优格式自动热替换） */
  preferPluginLyric: boolean;
  /** 自动识别背景歌词 */
  detectBackgroundLyrics: boolean;
  /** 为没有逐字时间的歌词统一生成字级时间戳 */
  autoGenerateWordByWord: boolean;
  /** 中文歌词繁简字形偏好 */
  chineseScriptPreference: ChineseScriptPreference;
  /** 字号随窗口高度调整 */
  adaptiveFontSize: boolean;
  /** 歌词主行字号（px） */
  fontSize: number;
  /** 副行字号跟随主行 */
  translationFontSizeFollowMain: boolean;
  /** 翻译/音译独立字号（px） */
  translationFontSize: number;
  /** 歌词字重（100~900） */
  fontWeight: number;
  /** 歌词混合模式 */
  lyricBlendMode: LyricBlendMode;
  /** Plus Lighter 前景强度百分比 */
  plusLighterStrength: number;
  /** 是否将发音显示在翻译上方 */
  swapTranslationPronunciation: boolean;
  /** 歌词与发音同时显示时的大字体内容 */
  largerLyricText: LargerLyricText;
  /** 逐字歌词仅有逐行发音时，是否强制将发音作为逐句主歌词 */
  forceLinePronunciationAsMain: boolean;
  /** 歌词字体 */
  fontFamily: string;
  /** 拉丁文字歌词字体（为空时跟随歌词字体） */
  fontFamilyLatin: string;
  /** 日文歌词字体（为空时跟随歌词字体） */
  fontFamilyJapanese: string;
  /** 韩文歌词字体（为空时跟随歌词字体） */
  fontFamilyKorean: string;
  /** 中文歌词字体（为空时跟随歌词字体） */
  fontFamilyChinese: string;
  /** 是否显示翻译歌词 */
  showTranslation: boolean;
  /** 未命中应用语言时是否回退其他语言翻译 */
  fallbackTranslation: boolean;
  /** 是否显示音译歌词 */
  showRomanization: boolean;
  /** 更大歌词为发音时是否显示原文 */
  showOriginal: boolean;
  /** 隐藏可确认的汉语拼音，不隐藏粤拼及其他类型发音 */
  hideChinesePronunciation: boolean;
  /** 合并时间连续、时值相近的 CJK 单字 */
  cjkSyllableMerge: boolean;
  /** 时值相似度下限（百分比） */
  cjkSyllableMatch: number;
  /** CJK 发音音节间统一补空格，忽略作者的音节分隔 */
  forceSyllableSpacing: boolean;
  /** 强制分隔开启时仍保留 Apple 词源的分词 */
  preserveAppleSyllableSpacing: boolean;
  /** 按歌词版本覆盖中文发音，缺省为自动识别 */
  lyricChineseReading: Record<string, "pinyin" | "jyutping">;
  /** 按曲目与版本保存的分词覆盖 */
  lyricVersionSpacing: Record<string, "original" | "spaces">;
  /** AMLL 是否独立计算逐词发音遮罩进度 */
  independentWordRomanizationProgress: boolean;
  /** 是否将康熙部首/CJK 兼容表意文字等非标准汉字还原为标准汉字 */
  normalizeNonStandardHan: boolean;
  /** 是否显示词内注音 */
  showRuby: boolean;
  /** 是否启用歌词缩放效果 */
  enableScale: boolean;
  /** 是否始终将背景行置于主行下方 */
  bgAlwaysBelow: boolean;
  /** 超长行智能换行 */
  enableBalancedWrap: boolean;
  /** 逐字高亮效果 */
  enableWordHighlight: boolean;
  /** 逐字上浮动画强度 */
  floatAnimationIntensity: LyricFloatAnimationIntensity;
  /** 强调效果（缩放 + 辉光 + 正弦浮动） */
  enableEmphasizeEffect: boolean;
  /** 禁用 CJK 歌词的强调效果 */
  disableCjkEmphasis: boolean;
  /** 多行同时高亮时是否临时抬高歌词对齐位置 */
  raiseAlignPositionOnOverlap: boolean;
  /** 同时高亮的主歌词行数上限 */
  maxHighlightedLines: 2 | 3;
  /** 逐行模糊效果 */
  enableBlur: boolean;
  /** 暂停时解除逐行模糊（需启用 enableBlur） */
  pauseClearBlur: boolean;
  /** 隐藏已播放行 */
  hidePassedLines: boolean;
  /** 弹簧动画预设 */
  springPreset: SpringPreset;
  /** 弹簧质量 */
  springMass: number;
  /** 弹簧阻尼 */
  springDamping: number;
  /** 弹簧刚度 */
  springStiffness: number;
  /** 激活行对齐位置（0~1） */
  alignPosition: number;
  /** 歌词水平对齐方式 */
  alignment: LyricAlignment;
  /** 逐字掩码渐变宽度 */
  wordFadeWidth: number;
  /** 非激活行透明度 */
  inactiveAlpha: number;
  /** 启用歌词排除 */
  enableExcludeLyrics: boolean;
  /** 用户自定义关键词 */
  excludeLyricsUserKeywords: string[];
  /** 用户自定义正则 */
  excludeLyricsUserRegexes: string[];
  /** 歌词引擎类型 */
  engine: "physics" | "amll";
  /** AMLL 垂直位移弹簧参数 */
  amllVerticalSpringMass: number;
  amllVerticalSpringDamping: number;
  amllVerticalSpringStiffness: number;
  amllVerticalSpringSoft: boolean;
  /** AMLL 缩放弹簧参数 */
  amllScaleSpringMass: number;
  amllScaleSpringDamping: number;
  amllScaleSpringStiffness: number;
  amllScaleSpringSoft: boolean;
  /** AMLL 歌词优化 */
  amllCleanUnintentionalOverlaps: boolean;
  amllTryAdvanceStartTime: boolean;
  amllSyncMainAndBackgroundLines: boolean;
  amllNormalizeSpaces: boolean;
  amllResetLineTimestamps: boolean;
}

/** 播放器设置 */
export interface PlayerSettings {
  /** 播放器背景类型 */
  playerBgType: PlayerBgType;
  /** 流体背景渲染引擎 */
  playerBgRenderer: PlayerBgRenderer;
  /** 流体背景帧率（fps） */
  playerBgFps: number;
  /** 流体背景流动速度 */
  playerBgFlowSpeed: number;
  /** 流体背景渲染缩放 */
  playerBgRenderScale: number;
  /** 暂停播放时冻结流体背景 */
  playerBgFreezeOnPause: boolean;
  /** 流体背景随低频节拍脉动 */
  playerBgBeat: boolean;
  /** Titanium 渲染器取色算法 */
  playerBgTitaniumPaletteAlgorithm: PaletteAlgorithm;
  /** Titanium 渲染器颗粒强度 */
  playerBgTitaniumGrain: number;
  /** Titanium 渲染器闪粉强度 */
  playerBgTitaniumSparkle: number;
  /** Titanium 渲染器金属高光强度 */
  playerBgTitaniumSheen: number;
  /** Titanium 渲染器金属化程度 */
  playerBgTitaniumMetalness: number;
  /** Titanium 渲染器锋线迁移时长（毫秒） */
  playerBgTitaniumCrestShiftMs: number;
  /** Titanium 渲染器抖动开关 */
  playerBgTitaniumDithering: boolean;
  /** 全屏播放器布局 */
  layout: PlayerLayout;
  /** 播放页封面/歌词分栏占比（0-1，封面侧宽度） */
  coverLyricRatio: number;
  /** 无歌词时自动居中封面并隐藏歌词区域 */
  autoCenterCover: boolean;
  /** 全屏播放器显示当前播放来源 */
  showPlaybackSource: boolean;
  /** 颜色是否跟随封面 */
  followCoverColor: boolean;
  /** 是否在全屏播放器启用动态封面 */
  motionCover: boolean;
  /** 全屏播放器自动进入沉浸模式（隐藏顶/底栏与鼠标） */
  autoImmersive: boolean;
  /** 输出设备名称，null 表示跟随系统默认 */
  outputDevice: string | null;
  /** 切换输出设备时暂停播放 */
  pauseOnDeviceSwitch: boolean;
  /** 是否为不同输出设备独立记忆音量 */
  rememberDeviceVolume: boolean;
  /** 默认设备输出延迟，单位毫秒 */
  deviceLatencyDefault: number;
  /** 独立设备延迟，记录更新时间用于容量淘汰 */
  deviceLatencies: Record<string, { latencyMs: number; updatedAt: number }>;
  /** 是否启用音乐频谱可视化 */
  enableSpectrum: boolean;
  /** 频谱单条宽度（px） */
  spectrumBarWidth: number;
  /** 是否反转频谱方向（启用后低频位于频谱两端） */
  reverseSpectrum: boolean;
  /** 在线歌曲音质偏好；实际可用级别取决于账号权限 */
  songLevel: QualityLevel;
  /** 允许完整音源不可用时播放试听片段 */
  allowTrialPlay: boolean;
  /** 时间显示格式 */
  timeFormat: TimeFormat;
  /** 显示进度条悬浮信息 */
  showProgressTooltip: boolean;
  /** 进度条悬浮时显示歌词 */
  showProgressLyric: boolean;
  /** 进度调节吸附最近歌词 */
  snapToLyric: boolean;
  /** 拖拽播放页进度条时让歌词跟随预览位置滚动 */
  followLyricOnProgressDrag: boolean;
  /** 播放时底部显示歌词而非歌手名 */
  showLyricInBar: boolean;
  /** 底部歌词展示模式 */
  barLyricMode: "lyric" | "translation" | "word";
  /** 播放时提前获取下一首的播放数据 */
  preloadNextTrack: boolean;
  /** 相邻曲目的播放过渡方式 */
  transitionMode: TransitionMode;
  /** 是否允许选择智能混音 */
  automixEnabled: boolean;
  /** 曲尾交接时机与淡化时长偏好 */
  transitionPreference: TransitionPreference;
  /** AutoMix 对拍与原速桥接都不适用时是否改用交叉过渡，关闭时直接切歌 */
  automixCrossfadeFallback: boolean;
  /** 歌曲列表双击 / 行首播放行为 */
  doubleClickPlayBehavior: PlayBehavior | "ask";
  /** 上一首按钮行为 */
  previousTrackBehavior: PreviousTrackBehavior;
  /** 搜索页播放行为（旧版迁移字段） */
  searchPlayBehavior?: PlayBehavior;
  /** 歌曲列表行首播放行为（旧版迁移字段） */
  songListPlayBehavior?: PlayBehavior;
}

/** 外观设置 */
export interface AppearanceSettings {
  /** 布局模式 */
  layoutMode: LayoutMode;
  /** 歌曲列表样式 */
  songListStyle: SongListStyle;
  /** 路由切换动效 */
  routeTransition: RouteTransition;
  /** 页面之间的共享元素过渡 */
  seamlessTransition: boolean;
  /** 减弱界面动画 */
  reduceMotion: boolean;
  /** 侧边栏折叠 */
  sidebarCollapsed: boolean;
  /** 侧边栏 Logo 快捷切换折叠状态 */
  sidebarShortcutToggle: boolean;
  /** 侧边栏歌单项显示封面 */
  sidebarPlaylistCover: boolean;
  /** 侧边栏导航分组（匿名分组，可命名；组间以分隔线或分组名区分） */
  sidebarNavGroups: SidebarNavGroup[];
  /** 侧边栏隐藏的导航项与歌单分组 */
  sidebarHiddenKeys: string[];
  /** 无可见项的分组是否保留分隔线（留白） */
  sidebarKeepEmptyDivider: boolean;
  /** 显示分组名时是否叠加分隔线 */
  sidebarNameWithDivider: boolean;
  /** 侧边栏歌单显示顺序 */
  sidebarPlaylistOrder: SidebarPlaylistOrder;
  /** 播放栏显示快捷音质切换 */
  showQualitySwitch: boolean;
  /** 点击关闭按钮的行为 */
  closeAction: "quit" | "hide";
  /** 记忆关闭选择 */
  rememberCloseChoice: boolean;
  /** 全局字体 */
  fontFamily: string;
  /** 性能监视器悬浮卡片 */
  showPerformanceMonitor: boolean;
}

/** 强迫症设置 */
export interface PresetSettings {
  /** 跳过指定关键词歌曲 */
  skipKeywordsSongs: boolean;
  /** 跳过指定关键词列表 */
  skipTrackKeywords: string[];
  /** 隐藏歌曲列表的 VIP 标签 */
  hideVipTag: boolean;
  /** 隐藏歌曲列表的音质标签 */
  hideQualityTag: boolean;
  /** 隐藏脏标（Explicit 标记） */
  hideExplicitTag: boolean;
  /** 显示歌曲副标题（别名） */
  showSubtitle: boolean;
}
