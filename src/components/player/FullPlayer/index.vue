<script setup lang="ts">
import type { Component } from "vue";
import type { PlayerLayout } from "@/types/settings";
import { useStatusStore } from "@/stores/status";
import { useSettingsStore } from "@/stores/settings";
import { useImmersiveMode } from "@/composables/useImmersiveMode";
import { switchPlayerLayout } from "@/services/playerTransition";
import { fullPlayerContextKey } from "./context";
import ClassicLayout from "./layouts/standard/ClassicLayout.vue";
import FullCoverLayout from "./layouts/standard/FullCoverLayout.vue";
import FullLyricLayout from "./layouts/standard/FullLyricLayout.vue";
import AppleLayout from "./layouts/apple/AppleLayout.vue";
import SpamLayout from "./layouts/spam/SpamLayout.vue";

/** 布局设置与布局组件的对应关系 */
const LAYOUTS: Record<PlayerLayout, Component> = {
  classic: ClassicLayout,
  fullCover: FullCoverLayout,
  fullLyric: FullLyricLayout,
  apple: AppleLayout,
  spam: SpamLayout,
};

const status = useStatusStore();
const settings = useSettingsStore();
/**
 * 等比例调节加法混合的三个通道，保留控件各自的透明度
 * @param compensateAmll - 是否应用 AMLL 亮度补偿
 */
const blendForeground = (compensateAmll = false) => {
  if (settings.lyric?.lyricBlendMode !== "plus-lighter") return undefined;
  const base = Math.min(100, settings.lyric.plusLighterStrength ?? 70);
  // 80% 后用平滑阶跃衰减补偿，避免滑块提前触顶
  const t = Math.max(0, (base - 80) / 20);
  const boost = compensateAmll ? 10 * (1 - t * t * (3 - 2 * t)) : 0;
  const strength = base + boost;
  const level = Math.round((strength * 255) / 100);
  return `${level} ${level} ${level}`;
};
const amllForeground = computed(() => {
  const channels = blendForeground(true);
  return channels && `rgb(${channels})`;
});
const { isPlaying, isPlayerExpanded } = storeToRefs(status);

const lyricMounted = ref(false);
const lyricReady = ref(false);
const contentPrepared = ref(false);
const playerVisible = ref(false);
const visualizerMounted = ref(false);
let visualizerIdle = 0;
const visibility = useDocumentVisibility();

const contentActive = computed(
  () => isPlayerExpanded.value && contentPrepared.value && visibility.value === "visible",
);

/** 实际渲染的布局，与设置解耦以便在切换前截取旧快照 */
const layout = ref(settings.player.layout);
watch(
  () => settings.player.layout,
  (value) => switchPlayerLayout(() => (layout.value = value)),
  { flush: "sync" },
);

/** 异步初始化动态背景和频谱，共享过渡期间不等待歌词首帧 */
const scheduleVisualizers = (): void => {
  if (
    visualizerIdle ||
    visualizerMounted.value ||
    !isPlayerExpanded.value ||
    visibility.value !== "visible"
  ) {
    return;
  }
  visualizerIdle = requestIdleCallback(
    () => {
      visualizerIdle = 0;
      if (isPlayerExpanded.value && visibility.value === "visible") {
        visualizerMounted.value = true;
      }
    },
    { timeout: 500 },
  );
};

/** 歌词完成首次布局后安排可视化初始化 */
const onLyricReady = (): void => {
  if (!isPlayerExpanded.value) return;
  lyricReady.value = true;
  scheduleVisualizers();
};

watch(visibility, (value) => {
  if (value === "visible" && (lyricReady.value || contentPrepared.value)) scheduleVisualizers();
});

/** 每次展开只初始化一次歌词，复用已挂载内容处理快速收起再展开 */
const preparePlayerContent = (): void => {
  if (contentPrepared.value) return;
  contentPrepared.value = true;
  lyricMounted.value = true;
  nextTick(() => {
    if (isPlayerExpanded.value && lyricReady.value) scheduleVisualizers();
  });
};

let slide: Animation | undefined;
let slidePanel: HTMLElement | undefined;
let restoreCover: (() => void) | undefined;

type CoverMeasurement = {
  bar: HTMLElement;
  full: HTMLElement;
  from: DOMRect;
  to: DOMRect;
  top: number;
  src: string;
  barRadius: string;
  borderRadius: string;
  boxShadow: string;
};

/** 快速反向操作时取消动画，接收 finished 的取消通知 */
const cancelEffect = (effect: Animation): void => {
  void effect.finished.catch(() => {});
  effect.cancel();
};

/** 滑动结束或中断时恢复真实封面 */
const clearCover = (): void => {
  if (slide) cancelEffect(slide);
  slide = undefined;
  if (slidePanel) slidePanel.style.willChange = "";
  slidePanel = undefined;
  restoreCover?.();
  restoreCover = undefined;
};

/** 在启动任何动画写入前集中完成布局测量，避免帧 0 强制同步重排 */
const measureCover = (panel: Element): CoverMeasurement | null => {
  if (!settings.appearance?.seamlessTransition || settings.reducedMotion) return null;
  const bar = document.querySelector<HTMLElement>('[data-player-cover="bar"]');
  const image = bar?.querySelector<HTMLImageElement>("img[data-cover-image]");
  const full = panel.querySelector<HTMLElement>('[data-player-cover="full"]');
  if (!bar || !image?.naturalWidth || !full || !full.animate) return null;
  const from = bar.getBoundingClientRect();
  const to = full.getBoundingClientRect();
  if (!from.width || !from.height || !to.width || !to.height) return null;
  const panelRect = panel.getBoundingClientRect();
  const barStyle = getComputedStyle(bar);
  const fullStyle = getComputedStyle(full);
  const artwork = full.querySelector<HTMLImageElement>(
    "[data-player-cover-current] img[data-cover-image]",
  );
  return {
    bar,
    full,
    from,
    to,
    top: to.top - panelRect.top,
    src: artwork?.naturalWidth ? artwork.currentSrc : image.currentSrc || image.src,
    barRadius: barStyle.borderRadius,
    borderRadius: fullStyle.borderRadius,
    boxShadow: fullStyle.boxShadow,
  };
};

/** 面板和封面在同一帧启动，收起时反向播放相同的关键帧 */
const movePanel = (panel: Element, done: () => void, opening: boolean): void => {
  clearCover();
  if (settings.reducedMotion || !panel.animate) {
    nextTick(done);
    return;
  }
  const cover = measureCover(panel);
  const timing: KeyframeAnimationOptions = {
    duration: 500,
    easing: "cubic-bezier(0.45,0,0.55,1)",
    direction: opening ? "normal" : "reverse",
    fill: "both",
  };
  slidePanel = panel as HTMLElement;
  slidePanel.style.willChange = "transform";
  slide = panel.animate(
    [{ transform: "translate3d(0,100%,0)" }, { transform: "translate3d(0,0,0)" }],
    timing,
  );
  slide.onfinish = () => done();
  if (cover) animateCover(cover, timing);
};

/** 从底栏展开播放页 */
const enterPanel = (panel: Element, done: () => void) => movePanel(panel, done, true);

/** 将播放页收回底栏 */
const leavePanel = (panel: Element, done: () => void) => movePanel(panel, done, false);

/** 仅动画 transform 与 clipPath 合成属性，兼顾流畅度与准确的圆角像素半径 */
const animateCover = (cover: CoverMeasurement, timing: KeyframeAnimationOptions): void => {
  const { bar, full, from, to, top, src, barRadius, borderRadius, boxShadow } = cover;
  const overlay = new Image();
  overlay.decoding = "async";
  overlay.src = src;
  overlay.alt = "";
  Object.assign(overlay.style, {
    position: "fixed",
    pointerEvents: "none",
    zIndex: "201",
    objectFit: "cover",
    left: to.left + "px",
    top: top + "px",
    width: to.width + "px",
    height: to.height + "px",
    maxWidth: "none",
    maxHeight: "none",
    transformOrigin: "top left",
    willChange: "transform, clip-path",
    boxShadow,
  });
  document.body.append(overlay);
  const scaleX = from.width / to.width;
  const scaleY = from.height / to.height;
  const barPx = Number.parseFloat(barRadius) || 0;
  const fromRx = barPx / scaleX;
  const fromRy = barPx / scaleY;
  const animation = overlay.animate(
    [
      {
        transform: `translate3d(${from.left - to.left}px,${from.top - top}px,0) scale(${scaleX},${scaleY})`,
        clipPath: `inset(0 round ${fromRx}px / ${fromRy}px)`,
      },
      {
        transform: "translate3d(0,0,0) scale(1,1)",
        clipPath: `inset(0 round ${borderRadius})`,
      },
    ],
    timing,
  );
  const hidden = [bar.parentElement ?? bar, full].map((el) =>
    el.animate([{ opacity: 0 }, { opacity: 0 }], timing),
  );
  restoreCover = () => {
    cancelEffect(animation);
    overlay.remove();
    hidden.forEach(cancelEffect);
  };
};

/** 滑入时并行准备歌词 */
const onBeforeEnter = (): void => {
  playerVisible.value = true;
  preparePlayerContent();
};

/** 滑入结束后恢复封面 */
const onAfterEnter = (): void => {
  clearCover();
  if (isPlayerExpanded.value && lyricReady.value) scheduleVisualizers();
};

/** 收起前取消可视化初始化，歌词随 contentActive 冻结 */
const onBeforeLeave = (): void => {
  progressLyricPreviewTime.value = null;
  cancelIdleCallback(visualizerIdle);
  visualizerIdle = 0;
};

/** 收起结束后卸载歌词与可视化 */
const onAfterLeave = (): void => {
  clearCover();
  playerVisible.value = false;
  contentPrepared.value = false;
  lyricMounted.value = false;
  lyricReady.value = false;
  visualizerMounted.value = false;
};

onBeforeUnmount(() => {
  clearCover();
  cancelIdleCallback(visualizerIdle);
});

const lyricLocateTick = ref(0);
const progressLyricPreviewTime = ref<number | null>(null);
const requestLyricLocate = (): void => {
  lyricLocateTick.value++;
};
const setProgressLyricPreviewTime = (timeMs: number | null): void => {
  progressLyricPreviewTime.value = timeMs;
};

const { immersive, onPlayerMouseEnter, onPlayerMouseLeave, onMainMove, onBarEnter, onBarLeave } =
  useImmersiveMode(isPlayerExpanded);

provide(fullPlayerContextKey, {
  immersive,
  playerVisible,
  lyricMounted,
  contentActive,
  lyricLocateTick: readonly(lyricLocateTick),
  progressLyricPreviewTime: readonly(progressLyricPreviewTime),
  onLyricReady,
  onBarEnter,
  onBarLeave,
  requestLyricLocate,
  setProgressLyricPreviewTime,
});
</script>

<template>
  <Teleport to="body">
    <Transition
      appear
      :css="false"
      @enter="enterPanel"
      @leave="leavePanel"
      @leave-cancelled="clearCover"
      @enter-cancelled="clearCover"
      @after-enter="onAfterEnter"
      @before-enter="onBeforeEnter"
      @before-leave="onBeforeLeave"
      @after-leave="onAfterLeave"
    >
      <div
        v-show="isPlayerExpanded"
        class="player-panel fixed inset-0 z-200 overflow-hidden text-cover"
        :class="immersive ? 'cursor-none [&_*]:!cursor-none' : ''"
        :style="{
          '--s-cover': blendForeground(),
          '--amll-foreground': amllForeground,
          '--lp-color': 'rgb(var(--s-cover))',
          '--player-blend': settings.lyric?.lyricBlendMode ?? 'normal',
        }"
        @mouseenter="onPlayerMouseEnter"
        @mousemove="onMainMove"
        @mouseleave="onPlayerMouseLeave"
      >
        <PlayerBackground :visible="playerVisible" :active="playerVisible" />
        <BottomSpectrum
          v-if="isPlayerExpanded && visualizerMounted && settings.player.enableSpectrum"
          :show="isPlaying && immersive"
        />
        <component :is="LAYOUTS[layout]" />
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* 父层直接淡入会隔离顶栏与背景，改为把进度传给顶栏和列表分别合成 */
@property --queue-opacity {
  syntax: "<number>";
  inherits: true;
  initial-value: 1;
}

.player-panel :deep(.queue-fade) {
  transition-property: --queue-opacity;
}

.player-panel :deep(.queue-hidden) {
  --queue-opacity: 0;
}

/* 在控件组与背景之间混合，保留封面、队列及弹出菜单的原色 */
.player-panel :deep([data-player-blend]),
.player-panel :deep([data-player-layout="top-bar"]),
.player-panel :deep([data-player-layout="bottom-bar"]),
.player-panel :deep([data-player-layout="lyric"]) {
  mix-blend-mode: var(--player-blend);
}
</style>
