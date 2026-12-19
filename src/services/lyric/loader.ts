import { appleMusicLyricFormat } from "@shared/appleMusicLyrics";
/**
 * 当前歌曲歌词加载服务
 */

import { toRaw } from "vue";
import type { Track, TrackDetail } from "@shared/types/player";
import type {
  LyricData,
  LyricFormat,
  LyricInput,
  TrackLyricPreference,
} from "@shared/types/lyrics";
import { withLyricVersion } from "@shared/utils/lyricVersion";
import { isPlatform } from "@shared/types/platform";
import { bestExternalIndex, detectFormat } from "@/utils/lyric/parse";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { DEFAULT_LYRIC_FORMAT_ORDER, DEFAULT_LYRIC_SOURCE_ORDER } from "@/types/settings";
import {
  embeddedLyricFromDetail,
  isBetterFormat,
  isPluginLyricPreferred,
  resolveAppleMusicTTML,
  resolveLocalRepoLyric,
  resolveManagedLyric,
  resolveOnlineByPreference,
  resolvePluginLyric,
  resolveStreamingByPreference,
  resolveTTMLOverlay,
  resolveUserLyric,
  type LocalLyric,
  type LyricBaseline,
  type OnlineResult,
  type ResolvedLyric,
} from "@/services/lyric/resolve";
import { consumePreloadedLyric } from "@/services/lyric/preload";
import {
  applyLyricSearchOverride,
  getEffectiveTrackLyricPreference,
} from "@/services/lyric/preference";
import { requestCachedAppleMusicTTML } from "@/services/lyric/request";
import type { LyricSourcePreference } from "@/types/settings";

/** 竞态 token */
let currentToken = 0;

/** 渲染进程歌词日志：经 IPC 落到主进程文件日志，便于定位歌词加载链路 */
const logLyric = (level: "info" | "warn" | "error", message: string): void => {
  void window.api.lyrics.log?.(level, message);
};

/** 用简短字符串描述当前已提交歌词，便于日志追踪 */
const describeActive = (): string => {
  const media = useMediaStore();
  const lyric = media.activeLyric;
  if (!lyric) return "null";
  return [
    lyric.source,
    lyric.format,
    lyric.platform ?? lyric.provider ?? "",
    `lines=${media.parsedLyric.length}`,
  ]
    .filter(Boolean)
    .join(":");
};

/** 将逐曲来源首选项映射到现有在线解析器支持的基础偏好 */
const basePreference = (choice: TrackLyricPreference): LyricSourcePreference => {
  if (choice.source === "platform" || choice.source === "amll") return choice.platform;
  if (choice.source === "localTtml") return "local";
  if (choice.source === "appleMusic") return "auto";
  return choice.source;
};

/**
 * 读取本地歌词
 * @param detail - 歌曲详细信息
 */
const readLocal = async (
  detail: TrackDetail,
): Promise<{ source: NonNullable<LyricData>; content: string } | null> => {
  const order = useSettingsStore().lyric.lyricFormatOrder ?? DEFAULT_LYRIC_FORMAT_ORDER;
  const idx = bestExternalIndex(detail.externalLyrics, order);
  if (idx !== -1) {
    const ext = detail.externalLyrics[idx];
    const result = await window.api.player.readLyricFile(ext.path);
    if (!result.success || result.data == null) return null;
    const format = ext.format === "ttml" ? detectFormat(result.data) : ext.format;
    return { source: { source: "external", format }, content: result.data };
  }
  return embeddedLyricFromDetail(detail);
};

/**
 * 提交歌词
 * @param token - 竞态 token
 * @param source - 歌词源
 * @param input - 歌词内容
 */
const commit = (token: number, source: LyricData, input: LyricInput | null): void => {
  if (token !== currentToken) return;
  useMediaStore().setLyric(
    source && input ? withLyricVersion(source, input.content) : source,
    input,
  );
  const media = useMediaStore();
  const desc = source
    ? `${source.source}:${source.format}:${source.platform ?? source.provider ?? ""}`
    : "null";
  logLyric("info", `commit → ${desc}, parsedLines=${media.parsedLyric.length}, token=${token}`);
};

/** 提交本地歌词 */
const commitLocal = (token: number, local: LocalLyric): void => {
  commit(token, local.source, { content: local.content });
};

/** 本地歌词转为候选结构，用作在线歌词的验证基准 */
const localToResolved = (local: LocalLyric): ResolvedLyric => ({
  source: local.source,
  input: { content: local.content },
});

/**
 * 提交歌词并返回解析是否有效
 * @param token - 竞态 token
 * @param source - 歌词源
 * @param input - 歌词内容
 */
const commitAndHasParsed = (
  token: number,
  source: NonNullable<LyricData>,
  input: LyricInput,
): boolean => {
  commit(token, source, input);
  if (token !== currentToken) return false;
  const media = useMediaStore();
  // 拼音过滤异步完成前 parsedLyric 会暂时为空，不能据此判定原始歌词解析失败
  return !!media.activeLyric && !!media.lyricContent;
};

/** 提交已解析歌词候选并返回是否有效 */
const commitResolvedAndHasParsed = (token: number, resolved: ResolvedLyric): boolean =>
  commitAndHasParsed(token, resolved.source, resolved.input);

/** 偏好切换前展示的歌词，新结果到来前仍留在屏幕上避免闪白 */
let staleLyric: LyricData = null;

/** 当前展示歌词的格式，偏好切换前的旧歌词不参与比较 */
const shownLyricFormat = (): LyricFormat | null => {
  const active = useMediaStore().activeLyric;
  return active && active !== staleLyric ? active.format : null;
};

/**
 * 尝试以更优格式提交歌词候选
 * 仅当候选格式优于当前展示格式（或当前无歌词）时写入，避免低优先级结果覆盖优质歌词；
 * 若写入后有效行为空但此前已有歌词，则自动恢复此前歌词
 * @param token - 竞态 token
 * @param source - 候选歌词源
 * @param input - 候选歌词内容
 * @returns 是否成功提交且有效展示
 */
const commitIfBetter = (
  token: number,
  source: NonNullable<LyricData>,
  input: LyricInput,
): boolean => {
  if (token !== currentToken) return false;
  const media = useMediaStore();
  const currentFormat = shownLyricFormat();
  if (currentFormat && !isBetterFormat(source.format, currentFormat)) {
    return false;
  }

  const prevSource = media.activeLyric;
  const prevInput = media.lyricContent;

  commit(token, source, input);

  if (media.activeLyric && media.lyricContent) {
    return true;
  }

  // 失败回滚，此前无歌词时也要清掉，否则空结果的格式会挡住后续来源
  media.setLyric(prevSource, prevInput);
  if (prevSource && prevSource === staleLyric) staleLyric = media.activeLyric;
  return false;
};

/** 当前 token 是否已触发过 TTML 拉取 */
let ttmlTriggeredToken = -1;

/**
 * 异步静默获取 TTML 覆盖并尝试升级
 * 非阻塞执行，不阻塞基础歌词展示与其它来源抢占
 * @param token - 竞态 token
 * @param track - 歌曲信息
 * @param baseline - 当前展示的主歌词，没有歌词时为 null
 * @param preferredPlatform - 单曲锁定 AMLL 来源时仅查对应平台
 * @param forceQuery - 用户自定义搜索时跳过歌曲 ID 直取
 */
const applyTTMLOverlay = (
  token: number,
  track: Track,
  baseline: LyricBaseline | null,
  preferredPlatform?: "netease" | "qqmusic",
  forceQuery = false,
): void => {
  resolveTTMLOverlay(track, baseline, preferredPlatform, forceQuery)
    .then((ttml) => {
      if (token !== currentToken || !ttml) return;
      commitIfBetter(token, ttml.source, ttml.input);
    })
    .catch((err) => {
      console.warn("[lyricLoader] applyTTMLOverlay failed:", err);
    });
};

/**
 * 本地歌曲按当前展示的歌词获取 TTML 覆盖，不等在线匹配
 * @param token - 竞态 token
 * @param track - 歌曲信息
 */
const applyLocalTTMLOverlay = (token: number, track: Track): void => {
  const media = useMediaStore();
  const shownFormat = media.parsedLyric.length > 0 ? (media.activeLyric?.format ?? null) : null;
  // 关闭在线优先时不覆盖已有歌词
  if (shownFormat && !useSettingsStore().lyric.smartPreferOnline) return;
  const baseline = shownFormat
    ? { format: shownFormat, content: media.lyricContent?.content ?? "" }
    : null;
  applyTTMLOverlay(token, track, baseline);
};

/**
 * 在线歌词就绪后触发 TTML 覆盖，同一轮加载只触发一次
 * @param token - 竞态 token
 * @param track - 歌曲信息
 * @param baseline - 当前展示的主歌词
 * @param preferredPlatform - 单曲锁定 AMLL 来源时仅查对应平台
 * @param forceQuery - 用户自定义搜索时跳过歌曲 ID 直取
 */
const tryApplyTTMLOverlay = (
  token: number,
  track: Track,
  baseline: LyricBaseline,
  preferredPlatform?: "netease" | "qqmusic",
  forceQuery = false,
): void => {
  if (token !== currentToken || ttmlTriggeredToken === token) return;
  ttmlTriggeredToken = token;
  applyTTMLOverlay(token, track, baseline, preferredPlatform, forceQuery);
};

/**
 * 提交歌词候选，在线歌词上屏后在后台尝试 TTML 升级
 * @param token - 竞态 token
 * @param track - 歌曲信息
 * @param lyric - 歌词候选
 * @param enableTtml - 是否允许尝试 TTML 升级
 * @param preferredPlatform - 单曲锁定 AMLL 来源时仅查对应平台
 * @param forceQuery - 用户自定义搜索时跳过歌曲 ID 直取
 */
const commitCandidate = (
  token: number,
  track: Track,
  lyric: ResolvedLyric,
  enableTtml = true,
  preferredPlatform?: "netease" | "qqmusic",
  forceQuery = false,
): void => {
  if (
    commitIfBetter(token, lyric.source, lyric.input) &&
    lyric.source.source === "online" &&
    !lyric.pinned &&
    enableTtml
  ) {
    tryApplyTTMLOverlay(
      token,
      track,
      { format: lyric.source.format, content: lyric.input.content },
      preferredPlatform,
      forceQuery,
    );
  }
};

/**
 * 提交在线歌词
 * 若成功则在后台异步触发 TTML 升级，解析后为空时优先回退本地
 * @param token - 竞态 token
 * @param track - 歌曲信息
 * @param online - 在线歌词结果
 * @param fallbackLocal - 本地回退歌词
 * @param preferredTtmlPlatform - false 禁用 TTML，或指定平台
 * @param forceQuery - 自定义搜索
 */
const applyOnline = (
  token: number,
  track: Track,
  online: OnlineResult,
  fallbackLocal: LocalLyric | null,
  preferredTtmlPlatform?: "netease" | "qqmusic" | false,
  forceQuery = false,
): void => {
  const media = useMediaStore();
  const current = media.activeLyric;
  const alreadyCommitted =
    current?.source === "online" &&
    current.platform === online.source.platform &&
    current.format === online.source.format;
  const ttmlPlatform = preferredTtmlPlatform === false ? undefined : preferredTtmlPlatform;

  // 已经提交过在线歌词，检查是否需要回退本地或触发 TTML 覆盖
  if (alreadyCommitted) {
    if (media.parsedLyric.length === 0 && fallbackLocal) {
      commitLocal(token, fallbackLocal);
      return;
    }
    if (preferredTtmlPlatform !== false) {
      tryApplyTTMLOverlay(
        token,
        track,
        { format: online.source.format, content: online.input.content },
        ttmlPlatform,
        forceQuery,
      );
    }
    return;
  }

  const preference = useSettingsStore().lyric.lyricSourcePreference;
  // 仅自动模式是智能选择，其余（含跟随自身）均为用户显式指令，来源权威高于格式优劣
  const isExplicit = preference !== "auto";
  // 自动模式下，若当前已展示更优歌词（如候选抢占或插件优选），不降级覆盖
  const shownFormat = shownLyricFormat();
  if (!isExplicit && shownFormat && !isBetterFormat(online.source.format, shownFormat)) {
    return;
  }

  // 尝试提交在线歌词，若失败则回退本地
  if (!commitAndHasParsed(token, online.source, online.input)) {
    if (fallbackLocal && !media.activeLyric) {
      commitLocal(token, fallbackLocal);
    }
    return;
  }

  if (preferredTtmlPlatform !== false) {
    tryApplyTTMLOverlay(
      token,
      track,
      { format: online.source.format, content: online.input.content },
      ttmlPlatform,
      forceQuery,
    );
  }
};

/** 尝试读取单曲手动管理歌词（含显式锁定 local 时的空处理） */
const tryManaged = async (
  token: number,
  track: Track,
  choice: TrackLyricPreference,
): Promise<boolean> => {
  if (choice.source === "local") {
    const resolved = await resolveManagedLyric(track);
    if (token !== currentToken) return true;
    if (resolved) commitResolvedAndHasParsed(token, resolved);
    else commit(token, null, null);
    return true;
  }
  if (choice.source !== "auto") return false;
  const resolved = await resolveManagedLyric(track);
  if (token !== currentToken) return false;
  return resolved ? commitResolvedAndHasParsed(token, resolved) : false;
};

/**
 * 本地歌词库匹配：命中即以最高优先级提交，调用方据此跳过在线请求
 * @param token - 竞态 token
 * @param track - 歌曲信息
 * @param choice - 单曲来源首选项
 * @param allowFallback - false 时在无命中不强制清空
 * @param forceQuery - 自定义搜索
 */
const tryLocalRepo = async (
  token: number,
  track: Track,
  choice: TrackLyricPreference,
  allowFallback = false,
  forceQuery = false,
): Promise<boolean> => {
  if (choice.source === "localTtml") {
    const resolved = await resolveLocalRepoLyric(track, forceQuery);
    if (token !== currentToken) return true;
    if (resolved) commitResolvedAndHasParsed(token, resolved);
    else if (allowFallback) commit(token, null, null);
    return true;
  }
  if (choice.source !== "auto") return false;
  const resolved = await resolveUserLyric(track);
  if (token !== currentToken) return false;
  return resolved ? commitResolvedAndHasParsed(token, resolved) : false;
};

/**
 * 手动选择或本地歌词库匹配：命中即以最高优先级提交
 * @param token - 竞态 token
 * @param track - 歌曲信息
 */
const tryUserLyric = async (token: number, track: Track): Promise<boolean> => {
  const resolved = await resolveUserLyric(track);
  if (token !== currentToken) return false;
  return resolved ? commitResolvedAndHasParsed(token, resolved) : false;
};

/**
 * 插件兜底匹配歌词：内置平台都没歌词时，向声明 musicLyric 的插件源逐个兜底
 * @param token - 竞态 token
 * @param track - 歌曲信息
 * @returns 是否已提交有效歌词
 */
const tryPluginFallback = async (token: number, track: Track): Promise<boolean> => {
  if (isPluginLyricPreferred()) return false;
  const resolved = await resolvePluginLyric(track);
  if (token !== currentToken) return false;
  return resolved ? commitResolvedAndHasParsed(token, resolved) : false;
};

/** 判断异步 Apple Music 结果是否能够按来源和格式优先级升级当前歌词 */
const shouldReplaceWithAppleMusic = (current: LyricData): boolean => {
  if (!current) return true;
  if (current.source !== "online") return false;
  const settings = useSettingsStore();
  const formatOrder = settings.lyric.lyricFormatOrder ?? DEFAULT_LYRIC_FORMAT_ORDER;
  const currentFormat = formatOrder.indexOf(current.format);
  const appleFormat = formatOrder.indexOf("ttml");
  if (currentFormat === -1 || (appleFormat !== -1 && appleFormat < currentFormat)) return true;
  if (appleFormat !== currentFormat) return false;
  const order = settings.lyric.lyricSourceOrder ?? DEFAULT_LYRIC_SOURCE_ORDER;
  const appleIndex = order.indexOf("appleMusic");
  if (appleIndex === -1) return false;
  const currentSource = current.provider ?? current.platform;
  const currentIndex = order.indexOf(currentSource as (typeof order)[number]);
  return currentIndex === -1 || appleIndex < currentIndex;
};

/** 异步搜索 Apple Music；先显示已命中的歌词，再按优先级热替换 */
const scheduleAppleMusicUpgrade = (token: number, track: Track, force = false): void => {
  void resolveAppleMusicTTML(track)
    .then((resolved) => {
      if (token !== currentToken) return;
      if (!resolved) {
        logLyric("info", `AM 升级无结果: ${track.title}`);
        return;
      }
      const media = useMediaStore();
      const replace = force || shouldReplaceWithAppleMusic(media.activeLyric);
      logLyric("info", `AM 升级: current=${describeActive()}, force=${force}, replace=${replace}`);
      if (replace) {
        const previous =
          media.activeLyric && media.lyricContent
            ? { source: media.activeLyric, input: media.lyricContent }
            : null;
        if (!commitResolvedAndHasParsed(token, resolved) && previous && token === currentToken) {
          commit(token, previous.source, previous.input);
          logLyric("info", "AM 提交后解析为空，已回退到上一有效歌词");
        }
      }
    })
    .catch((err) => {
      logLyric(
        "error",
        `AM 升级异常: ${track.title} ${err instanceof Error ? err.message : String(err)}`,
      );
    });
};

/** 缓存命中不触网，按来源优先级立即采用 Apple Music 歌词 */
const tryCachedAppleMusic = async (token: number, track: Track): Promise<boolean> => {
  let response: { ok: boolean; data?: string | null };
  try {
    response = await requestCachedAppleMusicTTML(track);
  } catch (err) {
    logLyric(
      "error",
      `tryCachedAppleMusic IPC 异常: ${err instanceof Error ? err.message : String(err)}`,
    );
    return false;
  }
  if (token !== currentToken || !response.ok || !response.data) return false;
  return commitAndHasParsed(
    token,
    { source: "online", format: appleMusicLyricFormat(response.data), provider: "appleMusic" },
    { content: response.data },
  );
};

/** 判断 Apple Music 是否是自动来源排序中的首个可检索来源 */
const isAppleMusicFirst = (choice: TrackLyricPreference): boolean => {
  if (choice.source === "appleMusic") return true;
  if (choice.source !== "auto") return false;
  const order = useSettingsStore().lyric.lyricSourceOrder ?? DEFAULT_LYRIC_SOURCE_ORDER;
  return order.indexOf("appleMusic") === 0;
};

/**
 * 插件优先加载
 * 插件请求与正常流程并发发出，任意一方就绪且更优时立即抢占展示
 * @param token - 竞态 token
 * @param track - 歌曲信息
 * @param run - 正常加载流程
 */
const withPluginPrefer = async (
  token: number,
  track: Track,
  run: () => Promise<void>,
): Promise<void> => {
  if (!isPluginLyricPreferred()) {
    await run();
    return;
  }
  const pluginTask = resolvePluginLyric(track).then((plugin) => {
    if (plugin && token === currentToken) {
      commitIfBetter(token, plugin.source, plugin.input);
    }
  });
  await run();
  await pluginTask;
};

/**
 * 流媒体歌词加载：按来源偏好解析，失败后使用插件和内嵌歌词兜底
 * @param token - 竞态 token
 * @param track - 歌曲信息
 * @param detail - 歌曲详细信息
 * @param choice - 单曲来源首选项
 */
const loadStreamingLyric = (
  token: number,
  track: Track,
  detail: TrackDetail | null,
  choice: TrackLyricPreference,
): Promise<void> =>
  withPluginPrefer(token, track, async () => {
    const resolved = await resolveStreamingByPreference(track, {
      preference: basePreference(choice),
      onCandidate: (lyric) => commitCandidate(token, track, lyric),
      shouldContinue: () => token === currentToken,
    });
    if (token !== currentToken) return;
    const embeddedFallback = embeddedLyricFromDetail(detail);
    if (resolved) commitCandidate(token, track, resolved);
    if (token !== currentToken || useMediaStore().parsedLyric.length > 0) return;
    if (await tryPluginFallback(token, track)) return;
    if (embeddedFallback) {
      commitIfBetter(token, embeddedFallback.source, { content: embeddedFallback.content });
    } else if (!useMediaStore().activeLyric) {
      commit(token, null, null);
    }
  });

/**
 * 在线平台歌曲歌词加载
 * @param token - 竞态 token
 * @param track - 歌曲信息
 * @param choice - 单曲来源首选项
 * @param forceQuery - 自定义搜索
 */
const loadPlatformLyric = (
  token: number,
  track: Track,
  choice: TrackLyricPreference,
  forceQuery: boolean,
): Promise<void> =>
  withPluginPrefer(token, track, async () => {
    const ttmlPlatform =
      choice.source === "platform" ? false : choice.source === "amll" ? choice.platform : undefined;
    const online = await resolveOnlineByPreference(track, {
      preference: basePreference(choice),
      onCandidate: (result) => {
        commitCandidate(
          token,
          track,
          result,
          ttmlPlatform !== false,
          ttmlPlatform === false ? undefined : ttmlPlatform,
          forceQuery,
        );
      },
      shouldContinue: () => token === currentToken,
      forceQuery,
    });
    if (token !== currentToken) return;
    if (online) {
      logLyric(
        "info",
        `loadPlatformLyric: online=${online.source.platform}:${online.source.format}`,
      );
      applyOnline(token, track, online, null, ttmlPlatform, forceQuery);
    } else if (
      !(await tryLocalRepo(token, track, choice, true, forceQuery)) &&
      !(await tryPluginFallback(token, track)) &&
      !useMediaStore().activeLyric
    ) {
      logLyric("warn", "loadPlatformLyric: 无在线/本地/插件歌词 → commit null");
      commit(token, null, null);
    }
  });

/**
 * 优先处理单曲纯音乐标记、固定版本和确认列表，固定版本失效时禁止静默切源
 * @param token - 当前加载序号
 * @param track - 原始歌曲
 * @param choice - 单曲偏好
 * @returns 是否已经决定本次加载结果
 */
const tryConfirmed = async (
  token: number,
  track: Track,
  choice: TrackLyricPreference,
): Promise<boolean> => {
  if (choice.instrumental) {
    commit(token, null, null);
    return true;
  }
  // 兼容旧版保存的本地固定 UUID，避免读取另一个当前激活的文件
  const pinned = choice.pinned ?? (choice.source === "local" ? choice.versionId : undefined);
  const ids = pinned ? [pinned] : choice.confirmed;
  if (!ids?.length || (!pinned && choice.source !== "auto")) return false;
  const saved = choice.confirmedVersions ?? [];
  const candidates = ids.every((id) => saved.some((item) => item.id === id))
    ? saved
    : await window.api.lyrics.getTrackCandidatesLocal(toRaw(track));
  if (token !== currentToken) return true;
  const settings = useSettingsStore().lyric;
  const sources: readonly string[] = settings.lyricSourceOrder ?? DEFAULT_LYRIC_SOURCE_ORDER;
  const formats = settings.lyricFormatOrder ?? DEFAULT_LYRIC_FORMAT_ORDER;
  const ranked = candidates
    .filter((item) => ids.includes(item.id) && item.content.trim())
    .map((item) => ({
      item,
      source: item.origin === "manual" ? -1 : sources.indexOf(item.origin),
      format: formats.indexOf(item.format),
    }))
    .sort((a, b) => a.source - b.source || a.format - b.format);
  for (const { item } of ranked) {
    const { origin, format, platform } = item;
    const source: NonNullable<LyricData> = {
      source: item.local ? "managed" : origin === "localTtml" ? "external" : "online",
      format,
      versionId: item.id,
      platform: isPlatform(origin) ? origin : platform,
      provider:
        origin === "appleMusic" || origin === "amll" || origin === "localTtml" ? origin : undefined,
    };
    if (commitAndHasParsed(token, source, item)) return true;
  }
  if (!pinned) return false;
  commit(token, null, null);
  return true;
};

/**
 * AM 排首位时先解析该来源，避免低优先级预载命中或并发返回覆盖它
 * @param token - 当前加载序号
 * @param track - 检索曲目
 * @returns 是否已命中或加载已过期
 */
const tryFirstAppleMusic = async (token: number, track: Track): Promise<boolean> => {
  if (await tryCachedAppleMusic(token, track)) return true;
  if (token !== currentToken) return true;
  const result = await resolveAppleMusicTTML(track).catch(() => null);
  return token !== currentToken || (!!result && commitResolvedAndHasParsed(token, result));
};

/** 开启新一轮加载周期 */
export const beginLoad = (): number => {
  currentToken++;
  useMediaStore().resetLyricState();
  return currentToken;
};

/**
 * 为当前 track 加载歌词
 * @param detail - 歌曲详细信息
 */
export const loadForTrack = async (detail: TrackDetail | null): Promise<void> => {
  const token = beginLoad();
  try {
    const media = useMediaStore();
    const track = media.track;
    if (!track) {
      commit(token, null, null);
      return;
    }
    const choice = await getEffectiveTrackLyricPreference(track);
    if (token !== currentToken) return;
    const search = applyLyricSearchOverride(track, choice);
    const searchTrack = search.track;
    logLyric(
      "info",
      `loadForTrack: ${track.source}:${track.id} "${track.title}" choice=${choice.source}, trackSource=${track.source}, forceQuery=${search.forceQuery}`,
    );
    if (await tryConfirmed(token, track, choice)) return;
    if (token !== currentToken) return;
    const appleFirst =
      isAppleMusicFirst(choice) && useSettingsStore().system.lyric.enableAppleMusicTTMLLyric;
    if (appleFirst && (await tryFirstAppleMusic(token, searchTrack))) return;
    if (!search.forceQuery && choice.source === "auto") {
      const preloaded = await consumePreloadedLyric(track);
      if (token !== currentToken) return;
      if (preloaded.hit) {
        if (commitResolvedAndHasParsed(token, preloaded.lyric)) return;
      }
    }
    if (await tryManaged(token, track, choice)) return;
    if (token !== currentToken) return;
    if (choice.source === "appleMusic") {
      if (!appleFirst) scheduleAppleMusicUpgrade(token, searchTrack, true);
      return;
    }
    if (choice.source === "auto" && !appleFirst) {
      scheduleAppleMusicUpgrade(token, searchTrack);
    }
    if (await tryLocalRepo(token, searchTrack, choice, false, search.forceQuery)) return;
    if (token !== currentToken) return;
    if (track.source === "plugin") {
      const plugin = await resolvePluginLyric(track);
      if (token !== currentToken) return;
      if (plugin) commitIfBetter(token, plugin.source, plugin.input);
      else if (media.parsedLyric.length === 0) commit(token, null, null);
      return;
    }
    if (isPlatform(track.source)) {
      await loadPlatformLyric(token, searchTrack, choice, search.forceQuery);
      return;
    }
    if (track.source === "streaming") {
      await loadStreamingLyric(token, searchTrack, detail, choice);
      return;
    }
    // 本地文件
    const local = detail ? await readLocal(detail) : null;
    if (token !== currentToken) return;
    if (local) commitLocal(token, local);
    const hasUsableLocal = !!local && media.parsedLyric.length > 0;
    applyLocalTTMLOverlay(token, searchTrack);

    await withPluginPrefer(token, track, async () => {
      const ttmlPlatform =
        choice.source === "platform"
          ? false
          : choice.source === "amll"
            ? choice.platform
            : undefined;
      const online = await resolveOnlineByPreference(searchTrack, {
        hasLocal: hasUsableLocal,
        localFormat: local?.source.format ?? null,
        local: hasUsableLocal ? localToResolved(local) : null,
        preference: basePreference(choice),
        onCandidate: (result) => {
          commitCandidate(
            token,
            searchTrack,
            result,
            ttmlPlatform !== false,
            ttmlPlatform === false ? undefined : ttmlPlatform,
            search.forceQuery,
          );
        },
        shouldContinue: () => token === currentToken,
        forceQuery: search.forceQuery,
      });
      if (token !== currentToken) return;
      if (online && (await tryUserLyric(token, searchTrack))) return;
      if (online) {
        if (media.activeLyric?.source === "online" && media.activeLyric.format === "ttml") return;
        applyOnline(token, searchTrack, online, local, ttmlPlatform, search.forceQuery);
      } else if (await tryLocalRepo(token, searchTrack, choice, true, search.forceQuery)) {
        return;
      } else if (!hasUsableLocal && !useMediaStore().activeLyric) {
        if (!(await tryPluginFallback(token, track))) {
          commit(token, null, null);
        }
      }
    });
  } catch (err) {
    const failedTrack = useMediaStore().track;
    logLyric(
      "error",
      `loadForTrack 异常: ${failedTrack?.title ?? "?"} ${err instanceof Error ? err.message : String(err)}`,
    );
    console.error("[lyricLoader] loadForTrack failed:", err);
    commit(token, null, null);
  }
};

/** 偏好变化时的刷新 */
const refreshPreference = async (): Promise<void> => {
  currentToken++;
  const token = currentToken;
  const media = useMediaStore();
  const track = media.track;
  if (!track) return;
  staleLyric = media.activeLyric;
  const choice = await getEffectiveTrackLyricPreference(track);
  if (token !== currentToken) return;
  const search = applyLyricSearchOverride(track, choice);
  const searchTrack = search.track;
  if (await tryConfirmed(token, track, choice)) return;
  if (token !== currentToken) return;
  if (
    isAppleMusicFirst(choice) &&
    useSettingsStore().system.lyric.enableAppleMusicTTMLLyric &&
    (await tryFirstAppleMusic(token, searchTrack))
  )
    return;
  if (track.source === "streaming") {
    await loadStreamingLyric(token, searchTrack, media.detail, choice);
    return;
  }
  if (isPlatform(track.source)) {
    await loadPlatformLyric(token, searchTrack, choice, search.forceQuery);
    return;
  }
  if (await tryManaged(token, track, choice)) return;
  if (token !== currentToken) return;
  if (choice.source === "appleMusic") {
    if (await tryCachedAppleMusic(token, searchTrack)) return;
    scheduleAppleMusicUpgrade(token, searchTrack, true);
    return;
  }
  if (choice.source === "auto") {
    if (isAppleMusicFirst(choice) && (await tryCachedAppleMusic(token, searchTrack))) return;
    scheduleAppleMusicUpgrade(token, searchTrack);
  }
  if (await tryLocalRepo(token, searchTrack, choice, false, search.forceQuery)) return;
  if (token !== currentToken) return;
  if (track.source === "plugin") {
    const plugin = await resolvePluginLyric(track);
    if (token !== currentToken) return;
    if (plugin) commitIfBetter(token, plugin.source, plugin.input);
    else commit(token, null, null);
    return;
  }
  const detail = media.detail;
  const local = detail ? await readLocal(detail) : null;
  if (token !== currentToken) return;
  const showingOnline = media.activeLyric?.source === "online";

  await withPluginPrefer(token, track, async () => {
    const ttmlPlatform =
      choice.source === "platform" ? false : choice.source === "amll" ? choice.platform : undefined;
    const online = await resolveOnlineByPreference(searchTrack, {
      hasLocal: !!local,
      localFormat: local?.source.format ?? null,
      local: local && localToResolved(local),
      preference: basePreference(choice),
      onCandidate: (result) => {
        commitCandidate(
          token,
          searchTrack,
          result,
          ttmlPlatform !== false,
          ttmlPlatform === false ? undefined : ttmlPlatform,
          search.forceQuery,
        );
      },
      shouldContinue: () => token === currentToken,
      forceQuery: search.forceQuery,
    });
    if (token !== currentToken) return;
    if (online) {
      applyOnline(token, searchTrack, online, local, ttmlPlatform, search.forceQuery);
      return;
    }
    if (showingOnline) {
      if (local) commitLocal(token, local);
      else commit(token, null, null);
    }
    applyLocalTTMLOverlay(token, searchTrack);
  });
};

/** 仅在影响歌词解析的配置内容变化时重新加载 */
export const watchLyricPreference = (): void => {
  const settings = useSettingsStore();
  watch(
    [
      () => settings.locale,
      () => settings.lyric.lyricSourcePreference,
      () => settings.lyric.lyricSourceOrder.join(","),
      () => settings.lyric.lyricFormatOrder.join(","),
      () => settings.lyric.smartPreferOnline,
      () => settings.lyric.preferPluginLyric,
      () => settings.lyric.detectBackgroundLyrics,
      () => settings.lyric.fallbackTranslation,
      () => settings.system.lyric.enableOnlineTTMLLyric,
      () => settings.system.lyric.enableAppleMusicTTMLLyric,
      () => settings.system.lyric.appleMusicStorefront,
      () => settings.system.lyric.appleMusicSearchRegions,
      () => settings.system.lyric.appleMusicTranslationLanguage,
      () => settings.system.lyric.appleMusicTranslationScript,
      () => settings.system.localLyric.enableLocalLyricOverride,
      () => JSON.stringify(settings.system.localLyric.repoDirs),
    ],
    () => {
      refreshPreference();
    },
  );
};
