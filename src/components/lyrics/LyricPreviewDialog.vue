<script setup lang="ts">
import { mergeCjkSyllables } from "@/utils/lyric/mergeCjkSyllables";
import type { LyricLine, LyricMatchCandidate } from "@shared/types/lyrics";
import type { Track } from "@shared/types/player";
import type { LyricPreviewState } from "@shared/types/lyricPreview";
import { normalizeLyricOffset } from "@shared/utils/lyricVersion";
import { getPresentationTime } from "@shared/utils/presentationTime";
import { pause as pauseMain, play as playMain, seek as seekMain } from "@/core/player";
import { resolveTrackSource } from "@/services/audioSource";
import { getCurrentTime } from "@/services/playback";
import { getLyricSpacing } from "@/services/lyric/spacing";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { useStatusStore } from "@/stores/status";
import { DELAY_ALT_STEP, DELAY_SHIFT_STEP, DELAY_STEP } from "@/utils/delayStep";
import { formatTime } from "@/utils/time";
import { toast } from "@/composables/useToast";
import {
  hasWordRomanization,
  promoteDefaultPronunciation,
  promotePronunciation,
  resolveDefaultRomanization,
} from "@/components/player/Lyrics/romanization";

const props = defineProps<{
  open: boolean;
  candidate: LyricMatchCandidate;
  track: Track;
  lines: LyricLine[];
}>();
const emit = defineEmits<{ "update:open": [open: boolean] }>();
const { t } = useI18n();
const status = useStatusStore();
const media = useMediaStore();
const settings = useSettingsStore();
const visibility = useDocumentVisibility();
const lineList = ref<HTMLElement>();
const position = ref(0);
const previewDuration = ref(0);
const previewPlaying = ref(false);
const loading = ref(false);
const ready = ref(false);
const saving = ref(false);
const offsetLoading = ref(false);
const busy = ref(false);
const error = ref(false);
const offset = ref(0);
const savedOffset = ref(0);
let sessionId: string | null = null;
let anchor = { time: 0, at: 0 };
let unsubscribe: (() => void) | undefined;

const followsMain = computed(() => {
  const { track } = media;
  return (
    track?.id === props.track.id &&
    track.source === props.track.source &&
    track.serverId === props.track.serverId &&
    track.serverRevision === props.track.serverRevision &&
    track.cueStartMs === props.track.cueStartMs
  );
});
const playing = computed(() =>
  followsMain.value ? status.state === "playing" : previewPlaying.value,
);
const duration = computed(() =>
  Math.max(
    1,
    (followsMain.value ? status.duration : previewDuration.value) || props.track.duration,
  ),
);
const speed = computed(() => (followsMain.value ? status.speed : 1));
const canSeek = computed(() => (followsMain.value || ready.value) && !busy.value);
const lyricTime = computed(() =>
  getPresentationTime(position.value, offset.value, status.deviceLatencyMs, speed.value),
);
const previewPronunciation = ref(false);
const previewSpacing = ref<"auto" | "original" | "spaces">("auto");
const initialSpacing = computed(() => {
  const resolved = getLyricSpacing(settings.lyric, props.track, {
    source: props.candidate.local ? "managed" : "online",
    versionId: props.candidate.id,
    format: props.candidate.format,
    provider: props.candidate.origin === "appleMusic" ? "appleMusic" : undefined,
  });
  return resolved === "auto" && props.lines.some((line) => line.generatedPronunciation)
    ? "original"
    : resolved;
});
const displayLines = computed(() => {
  const lyric = settings.lyric;
  const spacing = previewSpacing.value;
  const rawLines =
    spacing === "original"
      ? props.lines.map((line) => ({ ...line, preserveRomanizationSpacing: true }))
      : props.lines;
  const lines = lyric.cjkSyllableMerge
    ? mergeCjkSyllables(rawLines, lyric.cjkSyllableMatch, spacing === "spaces")
    : rawLines;
  const pronounced = previewPronunciation.value
    ? promoteDefaultPronunciation(
        lines,
        lyric.forceLinePronunciationAsMain,
        spacing === "spaces",
        lyric.showRomanization,
        lyric.showRomanization,
      )
    : lines;
  return pronounced.map((line, index) => {
    const original = lines[index];
    const originalText = original.words.map((word) => word.word).join("");
    const text = line.words.map((word) => word.word).join("");
    const promotedToPronunciation = text !== originalText;
    const hasWords = line.words.length > 1;
    const wordPronunciation = lyric.showRomanization && hasWordRomanization(original);
    const showPairedSub =
      wordPronunciation &&
      (!promotedToPronunciation || original.words.length === line.words.length);
    const wordItems =
      hasWords || showPairedSub
        ? line.words.map((word, wordIndex) => ({
            text: word.word,
            startTime: word.startTime,
            endTime: word.endTime,
            subText: !showPairedSub
              ? ""
              : promotedToPronunciation
                ? (original.words[wordIndex]?.word ?? "")
                : spacing === "original"
                  ? (word.romanWord ?? "")
                  : (word.romanWord?.trim() ?? ""),
          }))
        : [];
    return {
      ...line,
      text,
      spacing,
      showPairedSub,
      wordItems,
      translatedLyric: lyric.showTranslation ? line.translatedLyric : "",
      romanLyric: showPairedSub
        ? ""
        : promotedToPronunciation
          ? originalText
          : wordPronunciation && spacing !== "auto"
            ? promotePronunciation(original, "word", spacing === "spaces")
                .words.map((word) => word.word)
                .join("")
            : lyric.showRomanization || wordPronunciation
              ? resolveDefaultRomanization(line)
              : "",
    };
  });
});
const activeLines = computed(() => {
  if (!followsMain.value && !ready.value) return new Set<number>();
  const time = lyricTime.value;
  return new Set(
    props.lines.flatMap((line, index) =>
      line.startTime <= time && time < Math.max(line.endTime, line.startTime + 1) ? [index] : [],
    ),
  );
});
const primaryActiveIndex = computed(
  () => [...activeLines.value].find((idx) => !props.lines[idx]?.isBG) ?? [...activeLines.value][0],
);
let manualScrollUntil = 0;

/** 记录用户主动滚动，短时间内暂停自动居中滚动 */
const markManualScroll = (): void => {
  manualScrollUntil = performance.now() + 3000;
};

/**
 * 判断逐字预览中某个字是否已点亮
 * @param lineIndex - 歌词行索引
 * @param wordStartTime - 词元开始毫秒时间
 * @returns 是否处于已点亮状态
 */
const isWordLit = (lineIndex: number, wordStartTime: number): boolean =>
  activeLines.value.has(lineIndex) && lyricTime.value >= wordStartTime;

/** 从独立试听或主播放器读取时钟，按帧率节流刷新以驱动直接点亮 */
const syncPosition = (): void => {
  const current = followsMain.value
    ? getCurrentTime()
    : anchor.time + (previewPlaying.value ? performance.now() - anchor.at : 0);
  position.value = Math.min(
    duration.value,
    playing.value ? Math.floor(current / 33) * 33 : current,
  );
};
const { pause, resume } = useRafFn(syncPosition, { immediate: false });

/**
 * 接收属于当前临时播放器的状态
 * @param state - 独立播放器状态
 */
const receive = (state: LyricPreviewState): void => {
  if (state.sessionId !== sessionId) return;
  ready.value = state.ready;
  previewPlaying.value = state.playing;
  previewDuration.value = state.duration;
  if (!busy.value) {
    position.value = state.position;
    anchor = { time: state.position, at: performance.now() };
  }
  if (state.error) error.value = true;
};

/** 停止独立试听，释放状态订阅和对应的原生播放器 */
const closePreview = (): void => {
  const id = sessionId;
  sessionId = null;
  unsubscribe?.();
  unsubscribe = undefined;
  previewPlaying.value = false;
  previewDuration.value = 0;
  ready.value = false;
  loading.value = false;
  busy.value = false;
  anchor = { time: 0, at: 0 };
  if (id) void window.api.lyricPreview.close(id).catch(() => {});
};

/** 经用户点击播放后为另一首歌解析音源并创建一次性试听 */
const startPreview = async (): Promise<void> => {
  closePreview();
  const id = crypto.randomUUID();
  sessionId = id;
  const track = toRaw(props.track);
  loading.value = true;
  error.value = false;
  unsubscribe = window.api.lyricPreview.onState(receive);
  try {
    const source = await resolveTrackSource(track, { silent: true });
    if (sessionId !== id) return;
    if (!source) throw new Error("音源不可用");
    const state = await window.api.lyricPreview.open(id, track, source.source);
    if (sessionId !== id) {
      await window.api.lyricPreview.close(id);
      return;
    }
    receive(state);
  } catch {
    if (sessionId === id) error.value = true;
  } finally {
    if (sessionId === id) loading.value = false;
  }
};

/**
 * 操作当前临时播放器
 * @param action - 播放、暂停或定位
 * @param value - 定位毫秒数
 */
const control = async (action: "play" | "pause" | "seek", value?: number): Promise<void> => {
  const id = sessionId;
  if (!id || !ready.value || busy.value) return;
  busy.value = true;
  try {
    const state = await window.api.lyricPreview.control(id, action, value);
    if (sessionId === id && state) {
      busy.value = false;
      receive(state);
    }
  } catch {
    if (sessionId === id) error.value = true;
  } finally {
    if (sessionId === id) busy.value = false;
  }
};

/** 切换主播放器状态，或按需启动另一首歌的独立试听 */
const togglePlay = (): void => {
  if (!props.open || loading.value || busy.value) return;
  if (followsMain.value) void (playing.value ? pauseMain() : playMain());
  else if (ready.value) void control(playing.value ? "pause" : "play");
  else void startPreview();
};

/**
 * 定位正在跟随或试听的播放器
 * @param time - 音源时间，单位为毫秒
 */
const seek = (time: number): void => {
  if (!canSeek.value) return;
  if (followsMain.value) void seekMain(time);
  else void control("seek", time);
};

/**
 * 将歌词行时间换算为音源时间后定位
 * @param time - 歌词行的起始时间
 * @param index - 点击行在预览中的索引
 */
const seekLine = (time: number, index: number): void => {
  if (!canSeek.value) return;
  manualScrollUntil = 0;
  scrollToLine(index);
  seek(Math.max(0, time - offset.value + status.deviceLatencyMs * speed.value));
};

/**
 * 将指定歌词行滚动到预览容器可视范围的 30% 高度处
 * @param index - 目标歌词行索引
 * @param behavior - 滚动方式
 */
const scrollToLine = (index: number | undefined, behavior: ScrollBehavior = "smooth"): void => {
  if (index === undefined) return;
  const container = lineList.value;
  const el = container?.querySelector(`[data-line="${index}"]`) as HTMLElement | null;
  if (!container || !el) return;
  const containerRect = container.getBoundingClientRect();
  const lineRect = el.getBoundingClientRect();
  const offsetInView = container.clientHeight * 0.3 - lineRect.height / 2;
  const target = container.scrollTop + (lineRect.top - containerRect.top) - offsetInView;
  const top = Math.max(0, Math.min(target, container.scrollHeight - container.clientHeight));
  if (typeof container.scrollTo === "function") {
    container.scrollTo({ top, behavior });
  } else {
    container.scrollTop = top;
  }
};

/**
 * 空档按距歌词区间的距离定位，不改变高亮和播放进度
 * @param behavior - 首次打开时直接定位，手动操作时平滑滚动
 */
const locateActiveLine = (behavior: ScrollBehavior = "smooth"): void => {
  manualScrollUntil = 0;
  let target = primaryActiveIndex.value;
  if (target === undefined) {
    let distance = Infinity;
    const time = lyricTime.value;
    for (const [index, line] of props.lines.entries()) {
      const gap = Math.max(line.startTime - time, time - line.endTime, 0);
      if (
        gap < distance ||
        (gap === distance && target !== undefined && props.lines[target]?.isBG && !line.isBG)
      ) {
        target = index;
        distance = gap;
      }
    }
  }
  scrollToLine(target, behavior);
};

/** 保存当前版本的独立偏移，留在预览中继续查看效果 */
const save = async (): Promise<void> => {
  if (saving.value || offsetLoading.value) return;
  const draft = offset.value;
  saving.value = true;
  try {
    await window.api.lyrics.setVersionOffset(toRaw(props.track), toRaw(props.candidate), draft);
    savedOffset.value = draft;
    toast.success(t("lyricManager.offsetSaved"));
  } catch {
    toast.error(t("lyricManager.offsetSaveFailed"));
  } finally {
    saving.value = false;
  }
};

watch(
  () => props.open,
  async (open, _, onCleanup) => {
    closePreview();
    if (!open) return;
    let valid = true;
    onCleanup(() => {
      valid = false;
    });
    error.value = false;
    offsetLoading.value = true;
    offset.value = savedOffset.value = 0;
    manualScrollUntil = 0;
    syncPosition();
    previewPronunciation.value = settings.lyric.largerLyricText === "pronunciation";
    previewSpacing.value = initialSpacing.value;
    try {
      const saved = await window.api.lyrics.getVersionOffset(
        toRaw(props.track),
        toRaw(props.candidate),
      );
      if (valid) offset.value = savedOffset.value = saved;
    } catch {
      if (valid) toast.error(t("lyricManager.offsetLoadFailed"));
    } finally {
      if (valid) {
        offsetLoading.value = false;
        await nextTick();
        if (valid && !manualScrollUntil) locateActiveLine("instant");
      }
    }
  },
  { immediate: true },
);
watch(followsMain, () => {
  closePreview();
  error.value = false;
  syncPosition();
});
watch(
  [playing, visibility, busy, () => props.open],
  ([play, visible, pending, open]) => {
    if (open && play && visible === "visible" && !pending) resume();
    else {
      if (open && followsMain.value) syncPosition();
      pause();
    }
  },
  { immediate: true },
);
watch(
  () => status.position,
  () => {
    if (props.open && followsMain.value) syncPosition();
  },
);
watch(primaryActiveIndex, (nextIndex) => {
  if (!props.open || (!playing.value && !followsMain.value) || nextIndex === undefined) return;
  if (performance.now() < manualScrollUntil) return;
  scrollToLine(nextIndex, "smooth");
});
watch(
  [lineList, previewPronunciation, previewSpacing],
  () => {
    if (props.open && lineList.value) void nextTick(() => locateActiveLine("instant"));
  },
  { flush: "post" },
);
watch(ready, (isReady) => {
  if (isReady && props.open) {
    manualScrollUntil = 0;
    void nextTick(() => locateActiveLine("instant"));
  }
});
watch(visibility, (value) => {
  if (value === "hidden" && props.open) {
    closePreview();
    emit("update:open", false);
  }
});
onBeforeUnmount(closePreview);
</script>

<template>
  <SDialog
    :open="open"
    :title="t('lyricManager.previewSource')"
    :description="track.title"
    width="min(900px,90vw)"
    @update:open="emit('update:open', $event)"
  >
    <div
      class="overflow-hidden rounded-xl border border-solid border-outline-variant/20 bg-surface-panel"
    >
      <div
        class="flex flex-wrap items-center gap-3 border-b border-b-solid border-outline-variant/20 px-4 py-3"
      >
        <span class="text-xs text-on-surface-variant">
          {{ t(followsMain ? "lyricManager.previewFollowing" : "lyricManager.previewSession") }}
        </span>
        <SSlider
          class="min-w-24 flex-1"
          :model-value="position"
          :min="0"
          :max="duration"
          :step="1"
          :disabled="!canSeek"
          @update:model-value="seek"
        />
        <SButton
          variant="secondary"
          circle
          :loading="loading"
          :disabled="loading || busy"
          :title="t(playing ? 'lyricManager.pausePreview' : 'lyricManager.playPreview')"
          @click="togglePlay"
        >
          <template #icon>
            <IconLucidePause v-if="playing" />
            <IconLucidePlay v-else />
          </template>
        </SButton>
        <time class="text-xs tabular-nums">
          {{ formatTime(position) }} / {{ formatTime(duration) }}
        </time>
        <SButton
          variant="ghost"
          circle
          :title="t('player.locateCurrentLyric')"
          :disabled="!lines.length"
          @click="locateActiveLine()"
        >
          <template #icon><IconLucideLocateFixed /></template>
        </SButton>
        <p v-if="error" role="status" class="m-0 w-full text-xs text-red-500 dark:text-red-400">
          {{ t("lyricManager.previewFailed") }}
        </p>
      </div>
      <div
        ref="lineList"
        class="h-[46vh] min-h-48 overflow-y-auto px-4 py-3 sm:px-8"
        @wheel="markManualScroll"
        @pointerdown="markManualScroll"
        @touchstart="markManualScroll"
      >
        <button
          v-for="(line, index) in displayLines"
          :key="index"
          v-memo="[line, activeLines.has(index), activeLines.has(index) ? lyricTime : -1, canSeek]"
          type="button"
          :data-line="index"
          :data-active="activeLines.has(index)"
          :data-background="line.isBG"
          :disabled="!canSeek"
          class="block w-full appearance-none rounded-lg border-0 bg-transparent px-3 transition-colors"
          :class="[
            line.isDuet ? 'text-right' : 'text-left',
            line.isBG
              ? 'py-1 text-sm font-medium italic opacity-85 sm:text-base'
              : 'pt-3 pb-2 text-xl font-semibold sm:text-2xl',
            activeLines.has(index)
              ? 'bg-on-surface/5 text-on-surface'
              : 'text-on-surface-variant/55',
            canSeek && 'cursor-pointer hover:bg-on-surface/5 hover:text-on-surface',
          ]"
          @click="seekLine(line.startTime, index)"
        >
          <span
            v-if="line.wordItems.length"
            class="inline-flex flex-wrap items-start gap-y-1"
            :class="line.isDuet ? 'justify-end' : 'justify-start'"
          >
            <span
              v-for="(word, wordIndex) in line.wordItems"
              :key="wordIndex"
              class="inline-flex flex-col items-start"
              :class="
                line.showPairedSub &&
                line.spacing !== 'original' &&
                word.subText &&
                !/\s$/.test(word.text) &&
                !/\s$/.test(word.subText) &&
                !/^\s/.test(line.wordItems[wordIndex + 1]?.text ?? '')
                  ? 'mr-1.5'
                  : ''
              "
            >
              <span
                class="whitespace-pre-wrap transition-colors duration-75"
                :data-word-lit="isWordLit(index, word.startTime)"
                :class="
                  isWordLit(index, word.startTime)
                    ? 'text-on-surface'
                    : activeLines.has(index)
                      ? 'text-on-surface/40'
                      : 'text-on-surface-variant/50'
                "
              >
                {{ word.text }}
              </span>
              <span
                v-if="line.showPairedSub && word.subText"
                class="whitespace-pre-wrap text-xs font-normal leading-tight transition-colors duration-75"
                :data-sub-lit="isWordLit(index, word.startTime)"
                :class="
                  isWordLit(index, word.startTime)
                    ? 'text-on-surface/85'
                    : 'text-on-surface-variant/45'
                "
              >
                {{ word.subText }}
              </span>
            </span>
          </span>
          <span v-else class="block whitespace-pre-wrap break-words">{{ line.text }}</span>
          <small
            v-if="line.translatedLyric"
            class="mt-0.5 block whitespace-pre-wrap text-xs font-normal opacity-75"
          >
            {{ line.translatedLyric }}
          </small>
          <small
            v-if="line.romanLyric"
            class="block whitespace-pre-wrap text-xs font-normal opacity-65"
          >
            {{ line.romanLyric }}
          </small>
        </button>
      </div>
      <div
        class="flex flex-wrap items-center gap-2 border-t border-t-solid border-outline-variant/20 px-4 py-3"
      >
        <label class="flex items-center gap-2 text-sm">
          {{ t("lyricManager.versionOffset") }}
          <SNumberInput
            class="w-32"
            :model-value="offset"
            :min="-60000"
            :max="60000"
            :step="DELAY_STEP"
            :alt-step="DELAY_ALT_STEP"
            :shift-step="DELAY_SHIFT_STEP"
            unit="ms"
            update-on="blur"
            :disabled="offsetLoading"
            @update:model-value="offset = normalizeLyricOffset($event ?? 0)"
          />
        </label>
        <SButton variant="ghost" :disabled="offsetLoading" @click="offset = 0">
          {{ t("common.reset") }}
        </SButton>
        <SButton
          variant="secondary"
          :aria-pressed="previewPronunciation"
          @click="previewPronunciation = !previewPronunciation"
        >
          {{ t("settings.largerLyricText.label") }} ·
          {{
            t(
              previewPronunciation
                ? "settings.largerLyricText.pronunciation"
                : "settings.largerLyricText.lyrics",
            )
          }}
        </SButton>
        <SButton
          variant="secondary"
          :aria-pressed="previewSpacing === 'spaces'"
          @click="previewSpacing = previewSpacing === 'spaces' ? 'original' : 'spaces'"
        >
          {{ t("lyricManager.previewSpacing") }} ·
          {{ t("settings.lyricVersionSpacing." + previewSpacing) }}
        </SButton>
        <SButton
          class="ml-auto"
          type="primary"
          :loading="saving"
          :disabled="offsetLoading || offset === savedOffset"
          @click="save"
        >
          {{ t("lyricManager.saveOffset") }}
        </SButton>
      </div>
    </div>
  </SDialog>
</template>
