import type { Platform } from "./platform";
import type { Track } from "./player";

/** 歌词格式 */
export type LyricFormat =
  | "ttml"
  | "ttmlLine"
  | "lqe"
  | "lys"
  | "yrc"
  | "qrc"
  | "krc"
  | "lrcn"
  | "lnt"
  | "lrc"
  | "srt"
  | "ass";

/** 默认格式优先级（高到低）；本地外挂选择、TTML 升级判定共用 */
export const DEFAULT_LYRIC_FORMAT_ORDER: readonly LyricFormat[] = [
  "ttml",
  "lrcn",
  "lys",
  "qrc",
  "krc",
  "yrc",
  "ttmlLine",
  "lrc",
  "ass",
  "srt",
];

/** 歌词来源 */
export type LyricSource = "external" | "embedded" | "online" | "managed";

/** 歌词行语言；und-Hani 与 und-Latn 分别表示语言未知的汉字与拉丁文字 */
export type LyricLanguage = "ja" | "ko" | "zh-CN" | "yue" | "und-Hani" | "und-Latn";

/** 歌词数据 */
export type LyricData = {
  source: LyricSource;
  /** 托管文件 UUID 或提供方与正文摘要 */
  versionId?: string;
  format: LyricFormat;
  /** 本次解析结果是否具有真实或统一生成的逐字时间 */
  wordTimed?: boolean;
  /** 在线歌词所属平台，仅 source=online 时有值 */
  platform?: Platform;
  /** 区分平台原始歌词与 AMLL、本地 TTML 等解析提供方 */
  provider?: "amll" | "localTtml" | "appleMusic";
  /** 与基准比较得出的时间校正量，解析后加到歌词时间上 */
  timeShiftMs?: number;
} | null;

/** 歌词时间片段 */
export interface LyricSpan {
  /** 起始时间（毫秒） */
  startTime: number;
  /** 结束时间（毫秒） */
  endTime: number;
  /** 内容 */
  word: string;
}

/** 歌词单词 */
export interface LyricWord extends LyricSpan {
  /** 音译内容 */
  romanWord?: string;
  /** 是否包含不雅用语 */
  obscene?: boolean;
  /** 注音（如日语假名标注） */
  ruby?: LyricSpan[];
}

/** 一行歌词 */
export interface LyricLine {
  /** 自动补充的翻译及目标语言，原始歌词文件不改写 */
  generatedTranslation?: { method: "llm" | "api"; language: string };
  /** 自动补充或重新分词的发音 */
  generatedPronunciation?: { method: "llm" | "dictionary"; alignment?: "line" | "word" };
  /** 主歌词语言，用于字形选择与 HTML lang */
  language?: LyricLanguage;
  /**
   * 该行的所有单词
   * 如果是 LyRiC 等只能表达一行歌词的格式，这里就只会有一个单词且通常其始末时间和本结构的 `startTime` 和 `endTime` 相同
   */
  words: LyricWord[];
  /** 该行的翻译歌词，将会显示在主歌词行的下方 */
  translatedLyric: string;
  /** 该行的音译歌词，将会显示在翻译歌词行的下方 */
  romanLyric: string;
  /** 发音含显式分隔空格，提升为主文字时保留作者排版，不自动补空格。 */
  preserveRomanizationSpacing?: boolean;
  /** 主文字已完成发音排版，渲染器不再补空格或按空白重分音节。 */
  preserveWordSpacing?: boolean;
  /** 句子的起始时间，单位为毫秒 */
  startTime: number;
  /** 句子的结束时间，单位为毫秒 */
  endTime: number;
  /** 是否为背景歌词行 */
  isBG: boolean;
  /** 是否为对唱歌词行 */
  isDuet: boolean;
  /** 是否强制按逐句歌词渲染，不使用逐字高亮 */
  isLineLyric?: boolean;
}

/**
 * 歌词原始内容载荷：主 + 可选翻译 / 音译
 */
export interface LyricInput {
  /** 用于匹配度展示的来源曲目，不参与主播放队列 */
  sourceTrack?: LyricSearchSong;
  /** 已保存来源版本的精确平台身份 */
  sourceExtra?: LyricMatchExtra;
  /** 托管 AMLL 版本所绑定的平台 */
  sourcePlatform?: Platform;
  /** 主歌词原始文本 */
  content: string;
  /** 翻译原始文本 */
  translation?: string;
  translationFormat?: LyricFormat;
  /** 罗马音原始文本 */
  romaji?: string;
  romajiFormat?: LyricFormat;
}

/** 在线或本地歌词库的独立来源描述 */
export interface LyricSearchSource {
  origin: ManagedLyricOrigin;
  platform?: Platform;
}

/** 搜索结果仅携带曲目元数据，正文在选中后按需获取 */
export interface LyricSearchSong {
  cover?: string;
  coverOriginal?: string;
  id: string;
  mid?: string;
  title: string;
  artists: string[];
  album?: string;
  duration: number;
}

/** 来源曲目搜索分页，不在内存中累计所有页面 */
export interface LyricSourceSearchPage {
  items: LyricSearchSong[];
  hasMore: boolean;
  total?: number;
}

/** 用户手动管理的歌词记录 */
export interface ManagedLyric extends LyricInput {
  format: LyricFormat;
  importedAt: number;
  filename: string | null;
  filePath: string;
  versionId: string;
  origin: ManagedLyricOrigin;
  track?: Track;
}

/** 全曲目管理使用的轻量摘要，不携带歌词正文 */
export interface ManagedLyricSummary {
  trackSource: string;
  trackId: string;
  track?: Track;
  format: LyricFormat;
  filename: string | null;
  importedAt: number;
  versionCount: number;
}

/** 手动歌词版本的来源。 */
export type ManagedLyricOrigin = "manual" | "localTtml" | "amll" | "appleMusic" | Platform;

/** 单曲自定义搜索条件；为空时沿用歌曲元数据。 */
export interface LyricSearchOverride {
  title: string;
  artist: string;
}

/** 单曲歌词来源首选项，已确认的在线版本保留快照 */
export type TrackLyricPreference = (
  | { source: "auto" }
  | { source: "self" }
  | { source: "local"; versionId?: string }
  | { source: "localTtml" }
  | { source: "platform"; platform: Platform }
  | { source: "amll"; platform: "netease" | "qqmusic" }
  | { source: "appleMusic" }
) & {
  search?: LyricSearchOverride;
  /** 已确认的本地版本和在线版本标识 */
  confirmed?: string[];
  /** 在线版本快照，独立于可清理的来源缓存 */
  confirmedVersions?: LyricMatchCandidate[];
  /** 固定版本标识，取消固定后仍保留确认 */
  pinned?: string;
  instrumental?: boolean;
};

/** 单曲管理面板展示的歌词候选。 */
export interface LyricMatchCandidate extends LyricInput {
  id: string;
  origin: ManagedLyricOrigin;
  platform?: Platform;
  format: LyricFormat;
  filename: string;
  active: boolean;
  local: boolean;
  importedAt?: number;
  /** 内置来源查询结果；没有正文时仍用于向用户说明检索状态。 */
  status?: "available" | "disabled" | "tokenMissing" | "noMatch" | "error";
  /** 查询状态的人类可读说明，不包含任何敏感令牌。 */
  statusMessage?: string;
  /** 平台额外字段（来源跳转用的曲目 id / mid / hash） */
  extra?: LyricMatchExtra;
}

/** 单曲导入的歌词载荷 */
export interface ManagedLyricImport extends LyricInput {
  format: LyricFormat;
  filename: string;
}

/** 手动导入歌词的写入结果。 */
export type ManagedLyricImportResult =
  | { status: "imported" | "overwritten" | "attached"; versionId: string; activeChanged: boolean }
  | { status: "conflict"; versionId: string; filename: string };

/** 手动管理歌词文件的存储统计 */
export interface ManagedLyricStats {
  /** 独立歌词目录 */
  path: string;
  /** 文件总大小（字节） */
  size: number;
  /** 已管理歌词数量 */
  count: number;
}

/** 手动歌词目录迁移结果。 */
export type ManagedLyricMigrationResult =
  { ok: true; stats: ManagedLyricStats } | { ok: false; error: string };

/** 批量网易云 TTML 导入结果 */
export interface TtmlImportResult {
  imported: number;
  replaced: number;
  skipped: number;
  failed: number;
}

/** 平台额外字段 */
export interface LyricMatchExtra {
  /** 缓存命中时供歌词管理评估的实际来源信息 */
  sourceTrack?: LyricSearchSong;
  /** QM 的 mid */
  mid?: string;
  /** 平台数字 song id（netease/QM） */
  id?: string;
  /** kugou 的 hash */
  hash?: string;
}

/** 歌词匹配结果 */
export interface LyricMatchResult extends LyricInput {
  /** 服务端明确标记为纯音乐 */
  instrumental?: boolean;
  platform: Platform;
  /** 主歌词格式 */
  format: LyricFormat;
  /** 平台额外字段，netease/kugou 暂未使用 */
  extra?: LyricMatchExtra;
}

/** 歌词匹配 IPC 响应 */
export type LyricMatchResponse =
  { ok: true; data: LyricMatchResult | null } | { ok: false; error: string };

/** 手动匹配的歌词来源，ttml 指 AMLL TTML DB */
export type LyricMatchSource = Platform | "ttml";

/** 用户手动选择的歌词 */
export interface LyricManualMatch {
  platform: LyricMatchSource;
  /** 歌曲 id，KG 为 hash，TTML 为 AMLL 条目 id */
  id: string;
  name: string;
  artist: string;
  /** 毫秒 */
  duration?: number;
}

/** 候选与歌曲吻合的方面 */
export type LyricCandidateTag = "name" | "artist" | "duration";

/** 歌词搜索候选 */
export interface LyricSearchCandidate extends LyricManualMatch {
  album?: string;
  tags: LyricCandidateTag[];
  /** 是否为自动匹配规则下的最佳候选 */
  best: boolean;
  /** 是否为自动流程在该来源实际使用的歌曲 */
  autoMatched: boolean;
}

/** 歌词候选搜索 IPC 响应 */
export type LyricSearchResponse =
  { ok: true; data: LyricSearchCandidate[] } | { ok: false; error: string };

/** 歌词原文读取结果 */
export type LyricTextResponse = { ok: true; data: string | null } | { ok: false; error: string };

/** TTML 抓取 IPC 响应 */
export type LyricTTMLResponse =
  { ok: true; data: string | null; matchedId?: string } | { ok: false; error: string };

/** Apple Music TTML 凭据状态，不暴露令牌明文。 */
export interface AppleMusicTTMLStatus {
  hasMediaUserToken: boolean;
  /** 当前令牌持久化方式。 */
  storage: "secure" | "compatibility";
}

/** Apple Music TTML 检索结果，供单曲管理页展示搜索状态。 */
export interface AppleMusicTTMLFetchResult {
  lyric: string | null;
  status: "available" | "disabled" | "tokenMissing" | "noMatch" | "error";
  message?: string;
  /** 命中歌曲的 Apple Music catalog id（用于来源跳转） */
  songId?: string;
}

/** 渲染端歌词匹配入口 */
export interface LyricsApi {
  /** 渲染进程歌词加载日志，转发到主进程文件日志 */
  log: (level: "info" | "warn" | "error", message: string) => Promise<void>;
  /** 读取歌曲的手动管理歌词 */
  getManaged: (track: Track) => Promise<ManagedLyric | null>;
  /** 重新扫描歌曲歌词目录并同步数据库 */
  refreshManaged: (track: Track) => Promise<boolean>;
  /** 列出所有手动管理歌词 */
  listManaged: () => Promise<ManagedLyricSummary[]>;
  /** 统计本地歌词库中仍使用旧版 LRCN 的版本数 */
  scanLegacyLrcn: () => Promise<number>;
  /** 将旧版 LRCN 转为 v3 并返回各项处理数量 */
  migrateLegacyLrcn: (
    targetId?: string,
  ) => Promise<{ migrated: number; failed: number; failures?: { file: string; reason: string }[] }>;
  /** 搜索本地曲库曲目，供歌词复制目标选择 */
  searchTracks: (query: string) => Promise<Track[]>;
  /** 搜索在线曲目，供歌词复制目标选择 */
  searchOnlineTracks: (query: string) => Promise<Track[]>;
  /** 将一个手动歌词复制应用到多个曲目 */
  copyManaged: (source: Track, targets: Track[]) => Promise<number>;
  /** 删除歌曲的手动管理歌词 */
  removeManaged: (track: Pick<Track, "source" | "id">) => Promise<void>;
  /** 清空全部手动管理歌词 */
  clearManaged: () => Promise<void>;
  /** 读取手动管理歌词的独立存储统计 */
  getManagedStats: () => Promise<ManagedLyricStats>;
  /** 打开手动管理歌词目录 */
  openManagedDir: () => Promise<string>;
  /** 打开当前歌曲的手动歌词目录 */
  openManagedTrackDir: (track: Track) => Promise<string>;
  /** 选择手动导入歌词的新目录 */
  pickManagedDir: () => Promise<string | null>;
  /** 将手动导入歌词迁移到新目录 */
  moveManagedDir: (directory: string) => Promise<ManagedLyricMigrationResult>;
  /** 订阅手动歌词变更，用于立即刷新当前播放歌曲 */
  onManagedChanged: (callback: (data: { source: string; id: string } | null) => void) => () => void;
  /** 选择歌词文件并返回识别后的导入载荷 */
  pickManagedFile: () => Promise<ManagedLyricImport | null>;
  /** 写入歌曲的手动管理歌词 */
  setManaged: (
    track: Track,
    lyric: ManagedLyricImport,
    overwrite?: boolean,
  ) => Promise<ManagedLyricImportResult>;
  /** 读取单曲歌词来源首选项；null 表示沿用全局设置 */
  getTrackPreference: (track: Track) => Promise<TrackLyricPreference | null>;
  /** 写入单曲歌词来源首选项 */
  setTrackPreference: (track: Track, preference: TrackLyricPreference) => Promise<void>;
  /** 获取单曲的本地版本与在线匹配候选 */
  getTrackCandidates: (track: Track) => Promise<LyricMatchCandidate[]>;
  /** 仅获取指定在线或歌词库来源，不刷新其他来源 */
  getTrackSourceCandidates: (
    track: Track,
    origin: ManagedLyricOrigin,
  ) => Promise<LyricMatchCandidate[]>;
  /** 仅获取单曲的本地/managed 候选（不含在线搜索），供歌词管理面板先显示本地候选 */
  getTrackCandidatesLocal: (track: Track) => Promise<LyricMatchCandidate[]>;
  /** 保存优化后的歌词（创建/覆盖本地歌词；已是本地歌词则直接写文件），返回是否成功 */
  saveOptimizedLyric: (
    track: Pick<Track, "source" | "id"> & Partial<Track>,
    candidate: LyricMatchCandidate,
    input: LyricInput,
  ) => Promise<boolean>;
  /** 选择一个歌词候选并设为当前活跃版本 */
  selectTrackCandidate: (track: Track, candidate: LyricMatchCandidate) => Promise<boolean>;
  /** 删除非活跃的本地歌词版本 */
  deleteManagedVersion: (track: Track, versionId: string) => Promise<boolean>;
  /** 搜索内置歌词来源的元数据分页 */
  searchSourceTracks: (
    source: LyricSearchSource,
    keyword: string,
    offset: number,
  ) => Promise<LyricSourceSearchPage>;
  /** 按精确来源曲目加载一个版本 */
  loadSourceVersion: (
    source: LyricSearchSource,
    song: LyricSearchSong | string,
  ) => Promise<LyricMatchCandidate | null>;
  /** 将所选来源版本保存为托管歌词，其他来源不受影响 */
  saveSourceVersion: (track: Track, candidate: LyricMatchCandidate) => Promise<LyricMatchCandidate>;
  /** 重新获取当前版本，不改变歌曲的来源选择 */
  refetchCandidate: (
    track: Track,
    candidate: LyricMatchCandidate,
  ) => Promise<LyricMatchCandidate | null>;
  /** 删除本地文件或该在线版本的本地缓存 */
  deleteCandidate: (track: Track, candidate: LyricMatchCandidate) => Promise<boolean>;
  /** 读取当前版本的独立歌词偏移 */
  getVersionOffset: (track: Track, candidate: LyricMatchCandidate) => Promise<number>;
  /** 保存当前版本的独立歌词偏移 */
  setVersionOffset: (
    track: Track,
    candidate: LyricMatchCandidate,
    offsetMs: number,
  ) => Promise<number>;
  /** 选择目录并批量导入带网易云元数据的 TTML */
  importNeteaseTtmlDirectory: () => Promise<TtmlImportResult | null>;
  /** 按 id 直取某平台歌词，KG 依赖 track 的歌名和时长，prefetch 为 false 时不预热 TTML */
  matchById: (
    platform: Platform,
    id: string,
    track?: Track,
    prefetch?: boolean,
  ) => Promise<LyricMatchResponse>;
  /** 按 Track 元数据在某平台模糊搜索歌词 */
  matchByQuery: (platform: Platform, track: Track) => Promise<LyricMatchResponse>;
  /** 清除验证不通过的模糊匹配映射 */
  forgetMatch: (track: Track, platform: Platform) => Promise<void>;
  /** 记住验证通过的替代候选，下次直接使用 */
  rememberMatch: (track: Track, platform: Platform, id: string) => Promise<void>;
  /** 按关键词搜索某来源的歌词候选，并与歌曲比对 */
  searchCandidates: (
    platform: LyricMatchSource,
    keyword: string,
    track: Track,
  ) => Promise<LyricSearchResponse>;
  /** 按 AMLL 条目 id 取 TTML 歌词 */
  fetchTTMLById: (id: string) => Promise<LyricTextResponse>;
  /** 读取歌曲的手动选择 */
  getManualMatch: (track: Track) => Promise<LyricManualMatch | null>;
  /** 保存歌曲的手动选择 */
  setManualMatch: (track: Track, match: LyricManualMatch) => Promise<void>;
  /** 清除歌曲的手动选择 */
  clearManualMatch: (track: Track) => Promise<void>;
  /** 抓取 AMLL TTML DB 的 TTML 歌词，仅 NCM/QM 适用 */
  fetchTTMLOverlay: (
    track: Track,
    platform: "netease" | "qqmusic",
    forceQuery?: boolean,
  ) => Promise<LyricTTMLResponse>;
  /** 搜索并抓取 Apple Music TTML 歌词 */
  fetchAppleMusicTTML: (track: Track) => Promise<LyricTTMLResponse>;
  /** 仅读取 Apple Music TTML 持久化缓存，不触发网络搜索。 */
  getCachedAppleMusicTTML: (track: Track) => Promise<LyricTTMLResponse>;
  /** 获取 Apple Music TTML 凭据状态，不返回令牌明文 */
  getAppleMusicTTMLStatus: () => Promise<AppleMusicTTMLStatus>;
  /** 安全保存或清除 Apple Music Media-User-Token */
  setAppleMusicMediaUserToken: (
    token: string,
    storage?: "secure" | "compatibility",
  ) => Promise<AppleMusicTTMLStatus>;
  /** 迁移已保存令牌至指定存储方式，不向渲染进程暴露令牌。 */
  migrateAppleMusicMediaUserToken: (
    storage: "secure" | "compatibility",
  ) => Promise<AppleMusicTTMLStatus>;
  /** 验证已保存令牌，并实际发起一次 Apple Music 搜索 */
  verifyAppleMusicTTMLToken: () => Promise<AppleMusicTTMLFetchResult>;
  /** 按 Track 元数据搜索 AMLL TTML DB，用于没有可用平台 ID 或 ID 未命中的歌曲 */
  searchTTML: (track: Track) => Promise<LyricTextResponse>;
  /** 在本地歌词库中按歌曲信息和格式偏好匹配，命中返回歌词原文 */
  matchLocalLyric: (
    track: Track,
    order: readonly LyricFormat[],
    forceQuery?: boolean,
  ) => Promise<LyricTextResponse>;
  /** 弹出目录选择器，返回所选本地歌词库目录 */
  pickLyricRepoDir: () => Promise<string | null>;
}
