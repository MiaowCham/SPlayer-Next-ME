import type { CompletionOptions } from "../lyricCompletion";
import type { LyricLine } from "./lyrics";

/** 发音优化方式，离线词典支持中文、粤语、韩语和日语 */
export type PronunciationOptimization = "off" | "llm" | "dictionary";

/** 当前歌词版本的展示增强请求 */
export interface LyricEnhancementRequest {
  versionKey: string;
  chineseReading?: "pinyin" | "jyutping";
  songTitle?: string;
  action?: "read" | "auto" | "generate" | "delete" | "edit" | "switch";
  edit?: { format: string; original: string; text: string };
  kind?: "translation" | "pronunciation";
  rebuild?: boolean;
  locale: string;
  lines: LyricLine[];
  translate: boolean;
  pronunciation: PronunciationOptimization;
}

/** 离线发音词典标识 */
export type LyricDictionaryId = "ja" | "zh-pinyin" | "yue-jyutping" | "ko" | "ru";

/** 单项离线词典状态 */
export type LyricDictionaryItemState = "missing" | "downloading" | "ready" | "error";

/** 单项离线词典状态详情 */
export interface LyricDictionaryItemStatus {
  id: LyricDictionaryId;
  state: LyricDictionaryItemState;
  version: string;
  received: number;
  total: number;
  bytesPerSecond?: number;
  error?: string;
}

/** 全部离线词典聚合状态 */
export interface LyricDictionaryListStatus {
  state: "idle" | "downloading";
  items: LyricDictionaryItemStatus[];
}

/** 本地词典状态（兼容旧单日语词典结构） */
export interface LyricDictionaryStatus {
  installed: boolean;
  downloading: boolean;
  version: string;
}

/** 增强结果保留原歌词时序，只更新翻译和发音 */
export interface LyricEnhancementResult {
  lines: LyricLine[];
  warnings: string[];
}

/** 歌词增强 IPC，仅主进程接触密钥、词典和磁盘缓存 */
export interface LyricEnhancementApi {
  /** 仅在开发环境输出歌词显示诊断 */
  trace?: (stage: string, data: unknown) => void;
  /** 使用短句验证自定义翻译语言，不发送当前歌词 */
  testTarget: (
    provider: CompletionOptions["provider"],
    target: string,
    draftKey?: string,
  ) => Promise<"ok" | "invalid" | "auth" | "network" | "quota" | "failed">;
  enhance: (request: LyricEnhancementRequest) => Promise<LyricEnhancementResult>;
  dictionaryStatus: () => Promise<LyricDictionaryListStatus>;
  downloadDictionary: (id: LyricDictionaryId) => Promise<LyricDictionaryListStatus>;
  cancelDictionaryDownload: () => Promise<LyricDictionaryListStatus>;
  removeDictionary: (id: LyricDictionaryId) => Promise<LyricDictionaryListStatus>;
  onDictionaryStatus: (callback: (status: LyricDictionaryListStatus) => void) => () => void;
  clearCache: () => Promise<void>;
}
