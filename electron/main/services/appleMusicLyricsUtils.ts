import type { Track } from "@shared/types/player";

/** Apple Music 搜索候选。 */
export interface AppleMusicSong {
  artwork?: string;
  id: string;
  title: string;
  artist: string;
  duration: number;
  isrc: string;
  storefront: string;
  /** 是否具备逐字/逐音节歌词（优先于仅逐行歌词）。 */
  hasTimeSyncedLyrics: boolean;
}

/** Apple Music 候选匹配容错档位。 */
export type AppleMusicMatchLevel = "strict" | "standard" | "loose";

/** 标准化曲名与歌手，供跨平台候选匹配使用。 */
export const normalizeAppleMusicText = (value: string): string =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\p{S}\s]/gu, "");

/** 根据曲名、歌手与时长为 Apple Music 候选打分。 */
export const scoreAppleMusicSong = (track: Track, song: AppleMusicSong): number => {
  const title = normalizeAppleMusicText(track.title);
  const candidateTitle = normalizeAppleMusicText(song.title);
  const artists = normalizeAppleMusicText(track.artists.map((artist) => artist.name).join(" "));
  const candidateArtist = normalizeAppleMusicText(song.artist);
  let score =
    title === candidateTitle
      ? 10
      : title.includes(candidateTitle) || candidateTitle.includes(title)
        ? 5
        : 0;
  if (artists && (artists.includes(candidateArtist) || candidateArtist.includes(artists))) {
    score += 3;
  }
  if (track.duration > 0 && Math.abs(track.duration - song.duration) <= 2_000) score += 3;
  // 具备逐字歌词的候选优先，避免 Live 现场版等仅逐行歌词的版本抢占
  if (song.hasTimeSyncedLyrics) score += 1;
  return score;
};

/** 从候选列表中选出可信度最高的一首。 */
export const pickAppleMusicSong = (
  track: Track,
  songs: AppleMusicSong[],
  level: AppleMusicMatchLevel = "standard",
): AppleMusicSong | null => {
  let best: AppleMusicSong | null = null;
  let bestScore = 0;
  for (const song of songs) {
    const score = scoreAppleMusicSong(track, song);
    if (score > bestScore) {
      best = song;
      bestScore = score;
    }
  }
  const minimumScore: Record<AppleMusicMatchLevel, number> = {
    // 严格档要求曲名外再有歌手或时长佐证，避免同名歌曲误命中。
    strict: 13,
    standard: 8,
    // 宽松档用于 Apple 曲名含现场版等后缀、歌手译名不同的情况。
    loose: 5,
  };
  return bestScore >= minimumScore[level] ? best : null;
};

/** 从中文语言标签推导 AM 使用的字形脚本 */
export const chineseLyricScript = (language: string): string => {
  if (!/^zh(?:-|$)/i.test(language)) return "";
  return /^zh-(?:Hant|TW|HK|MO)(?:-|$)/i.test(language) ? "zh-Hant" : "zh-Hans";
};

/**
 * 保留 AM 翻译语言和脚本优先级，同时请求拉丁字母发音
 * @param language - 翻译语言标签
 * @param script - 用户指定的逗号分隔脚本列表
 * @returns 编码后的歌词请求参数
 */
export const buildAppleMusicLyricQuery = (language: string, script: string): string => {
  const params = new URLSearchParams({ extend: "ttmlLocalizations" });
  if (language) params.set("l[lyrics]", language);
  const scripts = new Map<string, string>();
  for (const tag of [...script.split(","), chineseLyricScript(language), "en-Latn"]) {
    const value = tag.trim();
    const key = value.toLowerCase();
    if (value && !scripts.has(key)) scripts.set(key, value);
  }
  params.set("l[script]", [...scripts.values()].join(","));
  return params.toString();
};
