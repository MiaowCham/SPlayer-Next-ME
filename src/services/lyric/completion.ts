import { lyricVersionOffsetKey } from "@shared/utils/lyricVersion";
import { useSettingsStore } from "@/stores/settings";
import type { Track } from "@shared/types/player";
import type { LyricInput, LyricLine } from "@shared/types/lyrics";
import type { LyricEnhancementRequest } from "@shared/types/lyricEnhancement";

/** 按曲目与原始版本内容定位补全，展示偏移、过滤和字体不参与缓存键 */
export async function completeLyrics(
  track: Track | null,
  input: LyricInput,
  versionId: string | undefined,
  lines: LyricLine[],
  action: NonNullable<LyricEnhancementRequest["action"]>,
  kind?: LyricEnhancementRequest["kind"],
  edit?: LyricEnhancementRequest["edit"],
) {
  const raw = JSON.stringify([
    track?.source,
    track?.serverId,
    track?.plugin?.pluginId,
    track?.id,
    track?.cueStartMs,
    versionId,
    input.content,
    input.translation,
    input.romaji,
  ]);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const versionKey = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  if (import.meta.env.DEV)
    window.api.lyricEnhancement.trace?.("dispatch", {
      versionKey,
      versionId,
      action,
      kind,
      track: track?.title,
      source: track?.source,
      count: lines.length,
    });
  return window.api.lyricEnhancement.enhance({
    versionKey,
    songTitle: [track?.title, track?.album?.name, input.sourceTrack?.title]
      .filter(Boolean)
      .join(" "),
    chineseReading:
      track && versionId
        ? useSettingsStore().lyric.lyricChineseReading?.[lyricVersionOffsetKey(track, versionId)]
        : undefined,
    lines: toRaw(lines),
    edit,
    action,
    kind,
    locale: useSettingsStore().locale,
    translate: false,
    pronunciation: "off",
  });
}
