<script setup lang="ts">
import { useLyricOptimizeDialog } from "@/composables/useLyricOptimizeDialog";
import { toast } from "@/composables/useToast";
import { dialog } from "@/composables/useDialog";
import type { LyricFormat, LyricInput } from "@shared/types/lyrics";
import type { Track } from "@shared/types/player";
import { compactTtmlToPretty, prettyTtmlToCompact } from "@/utils/lyric/ttmlBeautify";
import { normalizeTtml } from "@shared/utils/ttml";

import { useResizeObserver } from "@vueuse/core";
import { useSettingsStore } from "@/stores/settings";
import { parseLyric } from "@/utils/lyric/parse";
import { completeLyrics } from "@/services/lyric/completion";
import { completionTextFormat, formatCompletion } from "@shared/lyricCompletionText";
import type { CompletionKind } from "@shared/lyricCompletion";
import type { LyricLine } from "@shared/types/lyrics";

const optimize = useLyricOptimizeDialog();
const { t, locale } = useI18n();

/** 可内嵌翻译/发音的格式（无需单独文件） */
const EMBEDDED_FORMATS = new Set<LyricFormat>(["ttml", "ttmlLine", "lrcn", "lqe"]);

const candidate = computed(() => optimize.candidate.value);
const track = computed(() => optimize.track.value as unknown as Track | null);
const input = computed<LyricInput>(() => ({
  content: candidate.value?.content ?? "",
  translation: candidate.value?.translation,
  translationFormat: candidate.value?.translationFormat,
  romaji: candidate.value?.romaji,
  romajiFormat: candidate.value?.romajiFormat,
}));
const open = computed(() => optimize.open.value);

const format = computed<LyricFormat>(() => candidate.value?.format ?? "lrc");
const isEmbedded = computed(() => EMBEDDED_FORMATS.has(format.value));

/** 当前编辑的主歌词文本 */
const mainText = ref("");
/** 翻译 / 发音文本（仅非内嵌格式显示） */
const transText = ref("");
const romajiText = ref("");

/** TTML 是否切换到美化视图 */
const showPrettyTtml = computed(() => activeTab.value === "pretty");
/** 美化 TTML（由原始 TTML 生成/编辑） */
const prettyTtml = ref("");
/** TTML 与非内嵌格式共用的当前编辑页签。 */
const activeTab = ref("main");
const isTtml = computed(() => format.value === "ttml" || format.value === "ttmlLine");
const editor = ref<HTMLTextAreaElement>();
const chromeHeight = ref(150);
/** 按实际标题、标签和底栏高度限制拖动，给边框和舍入留出余量 */
useResizeObserver(
  () => editor.value?.closest<HTMLElement>('[role="dialog"]'),
  () => {
    const area = editor.value;
    const panel = area?.closest<HTMLElement>('[role="dialog"]');
    const body = area?.parentElement?.parentElement;
    if (area && panel && body)
      chromeHeight.value =
        Math.ceil(
          panel.offsetHeight - body.clientHeight + area.offsetTop - area.parentElement!.offsetTop,
        ) + 4;
  },
);
const overlays = ref<
  Partial<Record<CompletionKind, { original: string; text: string; label: string; empty: boolean }>>
>({});
const kinds = ["translation", "pronunciation"] as const;
const currentKind = computed(() => kinds.find((k) => k === activeTab.value));
const overlay = computed(() => (currentKind.value ? overlays.value[currentKind.value] : undefined));
const saving = ref(false);
let revision = 0;
onScopeDispose(() => {
  revision++;
});
let originalLines: LyricLine[] = [];
/** 只读取本地补全，保留原始解析行供保存时核对 */
async function loadOverlays(token: number) {
  const c = candidate.value;
  if (!c || !track.value || !window.api?.lyricEnhancement) return;
  const config = useSettingsStore().system.lyric.completion;
  if (!config.translationEnabled && !config.pronunciationEnabled) return;
  try {
    const lines = parseLyric(input.value, c.format, locale.value);
    const result = await completeLyrics(track.value, input.value, c.id, lines, "read");
    if (token !== revision) return;
    originalLines = lines;
    for (const kind of kinds) {
      const translation = kind === "translation";
      if (!(translation ? config.translationEnabled : config.pronunciationEnabled)) continue;
      const empty = !result.lines.some((l) =>
        translation ? l.generatedTranslation : l.generatedPronunciation,
      );
      const original = empty ? "" : formatCompletion(result.lines, kind, c.format);
      const label =
        t(translation ? "lyricManager.completeTranslation" : "lyricManager.completePronunciation") +
        " · " +
        completionTextFormat(result.lines, kind, c.format).toUpperCase();
      overlays.value[kind] = { original, text: original, label, empty };
    }
  } catch {
    if (token === revision) toast.error(t("settings.lyricEnhancement.failed"));
  }
}
const sourceTabs = computed(() =>
  isTtml.value
    ? [
        { key: "raw", label: t("lyricManager.rawTtml") },
        { key: "pretty", label: t("lyricManager.prettyTtml") },
      ]
    : [
        { key: "main", label: mainTabLabel.value },
        ...(!isEmbedded.value
          ? [
              { key: "trans", label: t("lyricManager.translation") },
              { key: "roma", label: t("lyricManager.romaji") },
            ]
          : []),
      ],
);
const tabs = computed(() => [
  ...sourceTabs.value,
  ...kinds.flatMap((key) => {
    const item = overlays.value[key];
    return item ? [{ key, label: item.label }] : [];
  }),
]);
const editorText = computed({
  get: () =>
    overlay.value
      ? overlay.value.text
      : activeTab.value === "pretty"
        ? prettyTtml.value
        : activeTab.value === "trans"
          ? transText.value
          : activeTab.value === "roma"
            ? romajiText.value
            : mainText.value,
  set: (value: string) => {
    if (overlay.value) overlay.value.text = value;
    else if (activeTab.value === "pretty") prettyTtml.value = value;
    else if (activeTab.value === "trans") transText.value = value;
    else if (activeTab.value === "roma") romajiText.value = value;
    else mainText.value = value;
  },
});

/** tab 标题：按实际格式显示（如 qrc → QRC） */
const mainTabLabel = computed(() => {
  if (format.value === "ttml") return "TTML";
  if (format.value === "ttmlLine") return "TTML";
  return format.value.toUpperCase();
});

const canEmbed = computed(() => isEmbedded.value);

// 重新打开或切换候选时重置编辑状态，避免上一首歌词的 tab 和内容串入。
watch(
  [open, candidate],
  () => {
    const c = candidate.value;
    revision++;
    overlays.value = {};
    originalLines = [];
    if (!open.value || !c) return;
    void loadOverlays(revision);
    mainText.value = c.content ?? "";
    transText.value = c.translation ?? "";
    romajiText.value = c.romaji ?? "";
    activeTab.value = isTtml.value ? "raw" : "main";
    if (isTtml.value) {
      try {
        const normalized = normalizeTtml(mainText.value);
        prettyTtml.value = normalized.formatted
          ? mainText.value
          : compactTtmlToPretty(mainText.value);
      } catch {
        // 保留无效文本供用户修正，保存时由解析校验阻止写入。
        prettyTtml.value = mainText.value;
      }
    }
  },
  { immediate: true },
);

/** 保存：把编辑结果写回本地歌词 */
const save = async (): Promise<void> => {
  if (!candidate.value || !track.value) return;
  const trackData = track.value as unknown as Track;
  const c = candidate.value;
  const changed = kinds.filter((k) => overlays.value[k]?.original !== overlays.value[k]?.text);
  if (changed.length || currentKind.value) {
    if (!changed.length) {
      toast.info(t("lyricManager.optimizeUnchanged"));
      return;
    }
    const token = revision;
    saving.value = true;
    try {
      for (const kind of changed) {
        if (token !== revision) return;
        const item = overlays.value[kind]!;
        const text = item.text;
        const result = await completeLyrics(
          trackData,
          input.value,
          c.id,
          originalLines,
          "edit",
          kind,
          { format: c.format, original: item.original, text },
        );
        if (result.warnings.length) throw Error(result.warnings.join("\n"));
        item.original = text;
        window.dispatchEvent(new Event("lyric-enhancement:changed"));
        window.dispatchEvent(new Event("lyric-completion:edited"));
        if (token !== revision) return;
      }
      toast.success(t("lyricManager.completionSaved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("settings.lyricEnhancement.failed"));
    } finally {
      saving.value = false;
    }
    return;
  }
  let content =
    (format.value === "ttml" || format.value === "ttmlLine") && showPrettyTtml.value
      ? prettyTtmlToCompact(prettyTtml.value)
      : mainText.value;
  if (isTtml.value) {
    try {
      content = normalizeTtml(content).content;
      if (
        new DOMParser().parseFromString(content, "application/xml").querySelector("parsererror")
      ) {
        throw new Error("TTML XML 格式无效");
      }
    } catch {
      toast.error(t("lyricManager.invalidTtml"));
      return;
    }
  }
  const trans = canEmbed.value ? undefined : transText.value;
  const romaji = canEmbed.value ? undefined : romajiText.value;

  // 无修改的保存（仅本地歌词）被拒绝
  const unchanged =
    content === c.content &&
    (trans ?? "") === (c.translation ?? "") &&
    (romaji ?? "") === (c.romaji ?? "");
  if (c.local && unchanged) {
    toast.info(t("lyricManager.optimizeUnchanged"));
    return;
  }

  // 已是本地歌词：改写前二次确认
  if (c.local) {
    const confirmed = await dialog.confirm({
      title: t("lyricManager.optimizeOverwriteTitle"),
      description: t("lyricManager.optimizeOverwriteDesc"),
      type: "warning",
    });
    if (!confirmed) return;
  }

  try {
    // IPC 需要可克隆的纯对象；构造最小字段，避免 Vue 只读代理无法被 structuredClone
    const ok = await window.api.lyrics.saveOptimizedLyric(
      {
        source: trackData.source,
        id: trackData.id,
        title: trackData.title,
        artists: trackData.artists?.map((artist) => ({ name: artist.name })),
      },
      {
        id: c.id,
        origin: c.origin,
        platform: c.platform,
        format: c.format,
        filename: c.filename,
        content: c.content,
        translation: c.translation,
        translationFormat: c.translationFormat,
        romaji: c.romaji,
        romajiFormat: c.romajiFormat,
        local: c.local,
        active: c.active,
        extra: c.extra ? { id: c.extra.id, mid: c.extra.mid, hash: c.extra.hash } : undefined,
      },
      { content, translation: trans, romaji },
    );
    if (ok) {
      toast.success(t("lyricManager.optimizeSaved"));
      optimize.hide();
    } else {
      toast.error(t("lyricManager.optimizeSaveFailed"));
    }
  } catch (e) {
    console.error("[lyricOptimize] save failed:", e);
    toast.error(t("lyricManager.optimizeSaveFailed"));
  }
};

/** 切换真实 Tab 前同步两个 TTML 视图，初始化不触发反向转换。 */
const switchTab = (nextTab: string): void => {
  if (nextTab === activeTab.value) return;
  if (isTtml.value) {
    if (activeTab.value === "pretty") mainText.value = prettyTtmlToCompact(prettyTtml.value);
    else prettyTtml.value = compactTtmlToPretty(mainText.value);
  }
  activeTab.value = nextTab;
};
</script>

<template>
  <SDialog
    :open="open"
    :title="t('lyricManager.optimize')"
    width="720px"
    tall
    @update:open="optimize.setOpen($event)"
  >
    <div class="flex flex-col gap-3">
      <STabs :model-value="activeTab" :tabs="tabs" @update:model-value="switchTab" />
      <textarea
        ref="editor"
        v-model="editorText"
        :readonly="overlay?.empty || saving"
        :placeholder="overlay?.empty ? t('lyricManager.completionEmpty') : undefined"
        :style="{ maxHeight: 'calc(85vh - ' + chromeHeight + 'px)' }"
        :aria-label="tabs.find((tab) => tab.key === activeTab)?.label"
        class="w-full h-[28rem] bg-surface-panel rounded-lg p-3 text-sm font-mono resize-y"
        spellcheck="false"
      />
    </div>

    <template #footer="{ close }">
      <SButton variant="secondary" @click="close">{{ t("common.cancel") }}</SButton>
      <SButton type="primary" :loading="saving" @click="save">{{ t("common.save") }}</SButton>
    </template>
  </SDialog>
</template>
