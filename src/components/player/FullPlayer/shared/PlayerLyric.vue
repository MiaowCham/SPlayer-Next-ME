<script setup lang="ts">
import type { DropdownMenuItem } from "@/components/ui/SDropdownMenu.vue";
import { getPresentationTime } from "@shared/utils/presentationTime";
import { useCopyText } from "@/composables/useCopyText";
import { toast } from "@/composables/useToast";
import { useStatusStore } from "@/stores/status";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { usePlaybackTime } from "@/composables/usePlaybackTime";
import { getCurrentTime } from "@/services/playback";
import { loadForTrack } from "@/services/lyric/loader";
import Lyrics from "@/components/player/Lyrics/index.vue";
import * as player from "@/core/player";
import IconLucideCopy from "~icons/lucide/copy";
import IconLucideListChecks from "~icons/lucide/list-checks";
import IconLucideLocateFixed from "~icons/lucide/locate-fixed";
import IconLucideRefreshCw from "~icons/lucide/refresh-cw";
import { useFullPlayer } from "../context";

const props = defineProps<{
  /** 当前布局下歌词区域是否可见 */
  visible: boolean;
}>();

const { t } = useI18n();
const { copy: copyText } = useCopyText();
const status = useStatusStore();
const media = useMediaStore();
const settings = useSettingsStore();
const {
  lyricMounted,
  contentActive,
  onLyricReady,
  lyricLocateTick,
  progressLyricPreviewTime,
  setProgressLyricPreviewTime,
} = useFullPlayer();

const lyricRef = ref<InstanceType<typeof Lyrics>>();
const initialLyricTimeMs = ref(0);
const displayTrack = computed(() => media.track ?? status.currentTrack);
const trackKey = computed(() => (media.track ? `${media.track.source}:${media.track.id}` : ""));
// 加载占位不挂载引擎，避免将旧曲的滚动位置和缓冲行带入新曲
const linesReady = computed(() => !media.lyricLoading && media.parsedLyric.length > 0);
// 新曲歌词先按零时刻布局，等音频时钟就绪再定位
const renderable = computed(() => !status.trackLoading && linesReady.value);
const hasLyric = computed(() => media.parsedLyric.length > 0 || media.lyricLoading);
const copyLyricOpen = ref(false);
const contextLyricLineText = ref("");

/**
 * 切歌加载期间不读取上一曲残留的时钟，避免首次布局落到歌词底部
 * @returns 歌词时间（毫秒）
 */
const lyricTimeMs = (): number =>
  status.trackLoading
    ? 0
    : getPresentationTime(
        getCurrentTime(),
        status.lyricOffsetMs,
        status.deviceLatencyMs,
        status.speed,
      );

const pendingTrackLocate = ref(false);
const engineReady = ref(false);
watch(
  lyricRef,
  () => {
    engineReady.value = false;
  },
  { flush: "sync" },
);

/** 首次布局与播放都已就绪时只定位一次，切歌、暂停或隐藏期间取消计时 */
watch(
  () =>
    pendingTrackLocate.value &&
    status.isPlaying &&
    renderable.value &&
    contentActive.value &&
    props.visible &&
    lyricRef.value &&
    engineReady.value
      ? trackKey.value
      : "",
  (key, _, onCleanup) => {
    if (!key) return;
    const timer = setTimeout(() => {
      pendingTrackLocate.value = false;
      lyricRef.value?.scrollToTime(lyricTimeMs());
    }, 80);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: "post" },
);

const locateCurrentLyric = (): void => {
  if (!renderable.value || progressLyricPreviewTime.value !== null) return;
  lyricRef.value?.scrollToTime(lyricTimeMs());
};

const minimizeLyricSpring = computed(
  () => settings.player.followLyricOnProgressDrag && progressLyricPreviewTime.value !== null,
);

let lyricSeekTarget: number | null = null;
const { start: startTick, stop: stopTick } = usePlaybackTime((currentMs) => {
  if (!status.trackLoading && !media.lyricLoading) {
    if (settings.player.followLyricOnProgressDrag && progressLyricPreviewTime.value !== null) {
      lyricRef.value?.setCurrentTime(
        getPresentationTime(
          progressLyricPreviewTime.value,
          status.lyricOffsetMs,
          status.deviceLatencyMs,
          status.speed,
        ),
        true,
      );
      return;
    }
    const seeking = player.isSeeking();
    if (!seeking || currentMs !== lyricSeekTarget) lyricSeekTarget = null;
    lyricRef.value?.setCurrentTime(
      getPresentationTime(currentMs, status.lyricOffsetMs, status.deviceLatencyMs, status.speed),
      seeking && lyricSeekTarget === null,
    );
  }
});

/** 仅在歌词实际可见时推送时间并运行渲染器 */
const syncActivity = (): void => {
  if (lyricMounted.value && contentActive.value && props.visible) {
    lyricRef.value?.setCurrentTime(lyricTimeMs());
    lyricRef.value?.resume();
    startTick();
  } else {
    stopTick();
    lyricRef.value?.freeze();
  }
};

watch([lyricMounted, contentActive, () => props.visible], syncActivity, { flush: "post" });

/** 引擎完成首次布局后同步运行状态并通知壳层 */
const onReady = (): void => {
  engineReady.value = true;
  syncActivity();
  onLyricReady();
};

// 挂载前记录初始时间；布局切换重建时同样生效。无歌词时引擎不会挂载，直接按就绪处理
watch(
  lyricMounted,
  (mounted) => {
    if (!mounted) return;
    initialLyricTimeMs.value = lyricTimeMs();
    if (!hasLyric.value) onLyricReady();
  },
  { immediate: true },
);

watch(hasLyric, (value) => {
  if (!lyricMounted.value) return;
  if (value) {
    initialLyricTimeMs.value = lyricTimeMs();
    return;
  }
  onLyricReady();
});

// 歌词变化时先推送精确时间
watch([() => media.parsedLyric, renderable], ([, ready]) => {
  if (!ready) return;
  const currentTime = lyricTimeMs();
  initialLyricTimeMs.value = currentTime;
  // 新实例由 onReady 在首轮测量完成后定位，不能提前消耗切歌请求
  if (!lyricRef.value || pendingTrackLocate.value) return;
  lyricRef.value.setCurrentTime(currentTime, true);
  void nextTick(locateCurrentLyric);
});

watch(lyricLocateTick, () => locateCurrentLyric());

watch(
  [
    () => settings.lyric.largerLyricText,
    () => settings.lyric.forceSyllableSpacing,
    () => settings.lyric.forceLinePronunciationAsMain,
    () => settings.lyric.independentWordRomanizationProgress,
  ],
  () => nextTick(locateCurrentLyric),
);

watch(
  trackKey,
  (key) => {
    engineReady.value = false;
    setProgressLyricPreviewTime(null);
    lyricSeekTarget = null;
    initialLyricTimeMs.value = 0;
    pendingTrackLocate.value = !!key;
  },
  { flush: "sync" },
);

// 切换歌词引擎时，重新计算初始并推送时间
watch(
  () => settings.lyric.engine,
  () => {
    initialLyricTimeMs.value = lyricTimeMs();
    nextTick(syncActivity);
  },
);

/**
 * 点击歌词时保留滚动动画，避免进度同步将行瞬移到终点
 * @param timeMs - 目标播放时间（毫秒）
 */
const handleLyricSeek = async (timeMs: number): Promise<void> => {
  pendingTrackLocate.value = false;
  lyricSeekTarget = timeMs;
  await player.seek(timeMs);
  if (!status.isPlaying) await player.play();
};

const lyricFontSize = computed(() =>
  settings.lyric.adaptiveFontSize
    ? `calc(${settings.lyric.fontSize} / 1080 * 100vh)`
    : `${settings.lyric.fontSize}px`,
);

const lyricSubFontSize = computed(() => {
  if (settings.lyric.translationFontSizeFollowMain) return "max(0.5em, 12px)";
  return settings.lyric.adaptiveFontSize
    ? `max(12px, calc(${settings.lyric.translationFontSize} / 1080 * 100vh))`
    : `${settings.lyric.translationFontSize}px`;
});

/**
 * 过滤辅助注音/音译子元素后提取纯净文本
 * @param root - 行内主文本或翻译节点
 * @param excludeSelector - 需要忽略的注音选择器
 * @returns 清理后的文本
 */
const extractCleanLyricText = (root: Element | null, excludeSelector: string): string => {
  if (!root) return "";
  const clone = root.cloneNode(true) as Element;
  clone.querySelectorAll(excludeSelector).forEach((el) => el.remove());
  return clone.textContent?.replace(/\s+/g, " ").trim() ?? "";
};

/**
 * 右键歌词区域时捕获鼠标命中的单行歌词文本
 * @param event - 鼠标右键事件
 */
const onLyricContextMenu = (event: MouseEvent): void => {
  const target = event.target as Element | null;
  const lineEl = target?.closest("[data-amll-role='line'], .lp-line-bg, .lp-line");
  if (!lineEl) {
    contextLyricLineText.value = "";
    return;
  }
  // 原版背景人声嵌在主行内，分别限定查询范围以免复制到另一声部
  const content = lineEl.querySelector(":scope > .lp-content") ?? lineEl;
  const mainEl = content.querySelector("[data-amll-role='main'], .lp-main");
  const transEl = content.querySelector("[data-amll-role='translation'], .lp-trans");
  const mainText = extractCleanLyricText(
    mainEl,
    ".FmKaba_romanWord, .FmKaba_rubyWord, .amll-roman-mask, .lp-roman-word, .lp-ruby, rt",
  );
  const transText = transEl?.textContent?.trim() ?? "";
  contextLyricLineText.value = [mainText, transText].filter(Boolean).join("\n");
};

const lyricContextMenuItems = computed<DropdownMenuItem[]>(() => [
  {
    key: "copyLine",
    label: t("player.lyricContext.copyLine"),
    icon: markRaw(IconLucideCopy),
    disabled: !contextLyricLineText.value,
  },
  {
    key: "copyMenu",
    label: t("player.lyricContext.copyMenu"),
    icon: markRaw(IconLucideListChecks),
    disabled: !hasLyric.value,
  },
  {
    key: "locate",
    label: t("player.lyricContext.locate"),
    icon: markRaw(IconLucideLocateFixed),
    separator: true,
    disabled: !hasLyric.value,
  },
  {
    key: "refresh",
    label: t("player.lyricContext.refresh"),
    icon: markRaw(IconLucideRefreshCw),
    disabled: !displayTrack.value,
  },
]);

/**
 * 执行歌词行右键菜单操作
 * @param key - 菜单项键名
 */
const onLyricContextSelect = (key: string): void => {
  if (key === "copyLine") {
    void copyText(contextLyricLineText.value);
  } else if (key === "copyMenu") {
    copyLyricOpen.value = true;
  } else if (key === "locate") {
    locateCurrentLyric();
  } else if (key === "refresh" && media.detail) {
    toast.info(t("player.lyricContext.refreshed"));
    void loadForTrack(media.detail);
  }
};
</script>

<template>
  <!-- 字号设在外层，让布局插入的头部信息与歌词同比缩放 -->
  <div class="relative flex-1 min-h-0 flex flex-col" :style="{ fontSize: lyricFontSize }">
    <slot name="header" />
    <SContextMenu cover :items="lyricContextMenuItems" @select="onLyricContextSelect">
      <div
        data-player-layout="lyric"
        class="lyric-area relative flex-1 min-h-0"
        :style="{
          '--lp-credit-opacity': '1',
          '--lp-sub-font-size': lyricSubFontSize,
          fontWeight: String(settings.lyric.fontWeight),
          fontFamily: settings.lyric.fontFamily || undefined,
          '--lyric-font-zh': settings.lyric.fontFamilyChinese || undefined,
          '--lyric-font-ja': settings.lyric.fontFamilyJapanese || undefined,
          '--lyric-font-ko': settings.lyric.fontFamilyKorean || undefined,
          '--lyric-font-latin': settings.lyric.fontFamilyLatin || undefined,
        }"
        @contextmenu.capture="onLyricContextMenu"
      >
        <Lyrics
          v-if="lyricMounted && linesReady"
          :key="trackKey"
          ref="lyricRef"
          :lyric-lines="media.parsedLyric"
          :initial-time="initialLyricTimeMs"
          :playing="renderable && status.isPlaying"
          :minimize-spring-params="minimizeLyricSpring"
          @seek="handleLyricSeek"
          @ready="onReady"
        />
        <div
          v-else-if="lyricMounted && !hasLyric && !status.trackLoading"
          class="w-full h-full flex items-center justify-center text-cover/30"
        >
          暂无歌词
        </div>
      </div>
    </SContextMenu>
    <CopyLyricsDialog v-model:open="copyLyricOpen" />
  </div>
</template>

<style scoped>
.lyric-area {
  filter: drop-shadow(0px 4px 6px rgba(0, 0, 0, 0.2));
  mask: linear-gradient(
    180deg,
    hsla(0, 0%, 100%, 0) 0,
    hsla(0, 0%, 100%, 0.6) 5%,
    #fff 10%,
    #fff 75%,
    hsla(0, 0%, 100%, 0.6) 85%,
    hsla(0, 0%, 100%, 0)
  );
}
</style>
