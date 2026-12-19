import { useStorage } from "@vueuse/core";
import type { Track, MotionCoverSource } from "@shared/types/player";

export type MotionProvider = Exclude<MotionCoverSource, "off" | "amFirst">;
interface TrackArtwork {
  motionSource?: MotionProvider;
  cover?: string;
  coverOriginal?: string;
  label?: string;
  disableMotion?: boolean;
}

/**
 * 按曲目身份独立保存封面选择，列表与原始曲目仍保留默认图
 * @param current - 当前曲目
 * @returns 可在同一窗口多个组件间同步的封面偏好
 */
export const useTrackArtwork = (current: () => Track | null | undefined) => {
  const key = computed(() => {
    const track = current();
    return (
      "track-artwork:" +
      JSON.stringify([
        track?.source,
        track?.serverId,
        track?.plugin?.pluginId,
        track?.id,
        track?.cueStartMs,
      ])
    );
  });
  return useStorage<TrackArtwork>(key, {}, undefined, { writeDefaults: false, flush: "sync" });
};
