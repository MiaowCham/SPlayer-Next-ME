<script setup lang="ts">
import { completeLyrics } from "@/services/lyric/completion";
import { toast } from "@/composables/useToast";
import type { CompletionKind } from "@shared/lyricCompletion";
import type { LyricLine, LyricMatchCandidate } from "@shared/types/lyrics";
import type { Track } from "@shared/types/player";
import type { DropdownMenuItem } from "@/components/ui/SDropdownMenu.vue";
import { buildClipboardLyric } from "@/utils/lyric/clipboard";
import { lyricMatchQuality, lyricSourceOffset } from "@shared/utils/lyricSource";
import { parseLyric } from "@/utils/lyric/parse";
import { lyricFeatureTags } from "@/utils/lyric/creation";
import { formatTime } from "@/utils/time";
import { useCopyText } from "@/composables/useCopyText";
import { lyricVersionOffsetKey } from "@shared/utils/lyricVersion";
import { useSettingsStore } from "@/stores/settings";
import IconLucideCheck from "~icons/lucide/check";
const props = defineProps<{
  candidate: LyricMatchCandidate;
  track: Track;
  sourceLabel: string;
  inUse: boolean;
  selected: boolean;
  confirmed?: boolean;
  loading: boolean;
  canDelete: boolean;
  sourceUrl: string | null;
  searchPreview?: boolean;
}>();
const emit = defineEmits<{
  confirm: [];
  pin: [];
  unpin: [];
  unconfirm: [];
  convert: [];
  search: [mode: "auto" | "search" | "id"];
  edit: [];
  remove: [];
  source: [];
  refetch: [];
}>();
const { t, locale } = useI18n();
const { copy: copyText } = useCopyText();
const settings = useSettingsStore();
const source = computed(() => {
  try {
    return {
      lines: parseLyric(props.candidate, props.candidate.format, locale.value),
      error: false,
    };
  } catch {
    return { lines: [], error: true };
  }
});
const completedLines = shallowRef<LyricLine[]>();
const preview = computed(() => ({
  lines: completedLines.value ?? source.value.lines,
  error: source.value.error,
}));
const completionBusy = ref(false);
let completionEpoch = 0;
const generatedTranslation = computed(() =>
  preview.value.lines.some((line) => line.generatedTranslation),
);
const generatedPronunciation = computed(() =>
  preview.value.lines.some((line) => line.generatedPronunciation),
);
const hasTranslation = computed(
  () =>
    generatedTranslation.value || source.value.lines.some((line) => line.translatedLyric?.trim()),
);
const hasPronunciation = computed(
  () =>
    generatedPronunciation.value ||
    source.value.lines.some(
      (line) =>
        line.romanLyric?.trim() ||
        line.words.some((word) => word.romanWord?.trim() || word.ruby?.length),
    ),
);

/**
 * 仅展示当前候选的补全结果，始终以源歌词发起请求
 * @param action - 读取、生成或删除补全
 * @param kind - 手动操作的补全类型
 */
const updateCompletion = async (
  action: "read" | "generate" | "delete" | "switch",
  kind?: CompletionKind,
): Promise<void> => {
  const epoch = ++completionEpoch;
  completionBusy.value = true;
  try {
    const result = await completeLyrics(
      props.track,
      props.candidate,
      props.candidate.id,
      source.value.lines,
      action,
      kind,
    );
    if (action !== "read" && !result.warnings.length)
      window.dispatchEvent(new Event("lyric-enhancement:changed"));
    if (epoch !== completionEpoch) return;
    completedLines.value = result.lines;
    if (action !== "read" && result.warnings.length) toast.warning(result.warnings.join("\n"));
  } catch {
    if (epoch === completionEpoch && action !== "read")
      toast.error(t("settings.lyricEnhancement.failed"));
  } finally {
    if (epoch === completionEpoch) completionBusy.value = false;
  }
};

watch(
  [source, () => props.track, () => props.searchPreview],
  () => {
    completionEpoch++;
    completedLines.value = undefined;
    completionBusy.value = false;
    if (!props.searchPreview && source.value.lines.length) void updateCompletion("read");
  },
  { immediate: true, flush: "sync" },
);
onScopeDispose(() => {
  completionEpoch++;
});

useEventListener(window, "lyric-completion:edited", () => {
  if (!props.searchPreview && source.value.lines.length) void updateCompletion("read");
});

const versionKey = computed(() => lyricVersionOffsetKey(props.track, props.candidate.id));
const readingChoice = computed(
  () => settings.lyric.lyricChineseReading?.[versionKey.value] ?? "auto",
);
const hasHan = computed(() =>
  source.value.lines.some((l) => l.words.some((w) => /\p{Script=Han}/u.test(w.word))),
);
const completionMenu = computed<DropdownMenuItem[]>(() => {
  const config = settings.system.lyric.completion;
  return [
    {
      key: "generate:translation",
      label: t(
        hasTranslation.value
          ? "lyricManager.rebuildTranslation"
          : "lyricManager.completeTranslation",
      ),
      disabled: !config.translationEnabled,
    },
    {
      key: "delete:translation",
      label: t("lyricManager.deleteTranslation"),
      show: generatedTranslation.value,
    },
    {
      key: "generate:pronunciation",
      separator: true,
      label: t(
        hasPronunciation.value
          ? "lyricManager.rebuildPronunciation"
          : "lyricManager.completePronunciation",
      ),
      disabled: !config.pronunciationEnabled,
    },
    {
      key: "delete:pronunciation",
      label: t("lyricManager.deletePronunciation"),
      show: generatedPronunciation.value,
    },
    ...(["auto", "pinyin", "jyutping"] as const).map((choice) => ({
      key: "reading:" + choice,
      show: hasHan.value,
      separator: choice === "auto",
      label: t("lyricManager.chineseReading." + choice),
      icon: readingChoice.value === choice ? IconLucideCheck : undefined,
    })),
  ];
});
const hasWords = computed(() => preview.value.lines.some((line) => line.words.length > 1));
const featureTags = computed(() => lyricFeatureTags(props.candidate, source.value.lines));
const effectOpen = ref(false);
const copyOpen = ref(false);
const versionOffset = ref<number | null>(null);
const matchQuality = computed(() => lyricMatchQuality(props.track, props.candidate.sourceTrack));
const sourceOffset = computed(() => lyricSourceOffset(props.candidate));
const lrcnVersion = computed(() => {
  if (props.candidate.format !== "lrcn") return null;
  return /^\s*\[\s*version\s*:\s*([^\]]+?)\s*\]\s*$/im.exec(props.candidate.content)?.[1] ?? "2.x";
});
watch(
  [() => props.candidate.id, effectOpen],
  async () => {
    const id = props.candidate.id;
    versionOffset.value = null;
    try {
      const value = await window.api.lyrics.getVersionOffset(
        toRaw(props.track),
        toRaw(props.candidate),
      );
      if (props.candidate.id === id) versionOffset.value = value;
    } catch {
      /* 面板仍可查看未校准的版本 */
    }
  },
  { immediate: true },
);

const searchMenuItems = computed<DropdownMenuItem[]>(() => [
  { key: "auto", label: t("lyricManager.autoReplaceVersion") },
  { key: "search", label: t("lyricManager.searchSelectVersion") },
  { key: "id", label: t("lyricManager.importVersionId") },
]);

const currentSpacing = computed<"auto" | "original" | "spaces">(
  () => settings.lyric.lyricVersionSpacing[versionKey.value] ?? "auto",
);

const actionMenuItems = computed<DropdownMenuItem[]>(() => [
  { key: "refetch", label: t("lyricManager.refetchVersion"), disabled: props.loading },
  { key: "edit", label: t("lyricManager.optimize") },
  { key: "source", label: t("lyricManager.openSource"), show: !!props.sourceUrl },
  {
    key: "completion",
    separator: true,
    label: t("settings.section.lyricCompletion"),
    disabled: props.loading || completionBusy.value || !source.value.lines.length,
    children: completionMenu.value,
  },
  {
    key: "spacing",
    label: t("settings.lyricVersionSpacing.label"),
    show: !!props.candidate.content,
    children: [
      {
        key: "spacing:auto",
        label: t("settings.lyricVersionSpacing.auto"),
        icon: currentSpacing.value === "auto" ? IconLucideCheck : undefined,
      },
      {
        key: "spacing:original",
        label: t("settings.lyricVersionSpacing.original"),
        icon: currentSpacing.value === "original" ? IconLucideCheck : undefined,
      },
      {
        key: "spacing:spaces",
        label: t("settings.lyricVersionSpacing.spaces"),
        icon: currentSpacing.value === "spaces" ? IconLucideCheck : undefined,
      },
    ],
  },
  {
    key: "remove",
    label: t("lyricManager.deleteVersion"),
    separator: !!props.candidate.content,
    disabled: !props.canDelete || props.loading,
  },
]);

const copyMenuItems = computed<DropdownMenuItem[]>(() => [
  { key: "select", label: t("lyricManager.selectCopy") },
  { key: "text", label: t("lyricManager.copyText"), separator: true },
  { key: "textTranslation", label: t("lyricManager.copyTextTranslation") },
  { key: "timedText", label: t("lyricManager.copyTimedText"), separator: true },
  { key: "timedTranslation", label: t("lyricManager.copyTimedTranslation") },
]);

/**
 * 执行替换版本菜单项
 * @param key - 替换方式
 */
const onSearchMenuSelect = (key: string): void => {
  if (key === "auto" || key === "search" || key === "id") emit("search", key);
};

/**
 * 执行更多操作菜单项
 * @param key - 操作键名
 */
const onActionMenuSelect = (key: string): void => {
  if (
    key === "generate:translation" ||
    key === "generate:pronunciation" ||
    key === "delete:translation" ||
    key === "delete:pronunciation"
  ) {
    if (!completionBusy.value)
      void updateCompletion(
        key.startsWith("delete:") ? "delete" : "generate",
        key.endsWith(":translation") ? "translation" : "pronunciation",
      );
    return;
  }
  if (key === "reading:auto" || key === "reading:pinyin" || key === "reading:jyutping") {
    const choice = key.slice(8);
    if (choice === readingChoice.value) return;
    const preferences = (settings.lyric.lyricChineseReading ??= {});
    if (choice === "pinyin" || choice === "jyutping") preferences[versionKey.value] = choice;
    else delete preferences[versionKey.value];
    const config = settings.system.lyric.completion;
    const rebuild =
      generatedPronunciation.value &&
      config.pronunciationEnabled &&
      config.pronunciationMode === "dictionary";
    void updateCompletion(rebuild ? "switch" : "read", "pronunciation");
    if (!rebuild) window.dispatchEvent(new Event("lyric-enhancement:changed"));
    return;
  }
  if (key === "refetch") emit("refetch");
  else if (key === "edit") emit("edit");
  else if (key === "source") emit("source");
  else if (key === "remove") emit("remove");
  else if (key === "spacing:original" || key === "spacing:spaces") {
    settings.lyric.lyricVersionSpacing[versionKey.value] = key.slice("spacing:".length) as
      "original" | "spaces";
  } else if (key === "spacing:auto") {
    delete settings.lyric.lyricVersionSpacing[versionKey.value];
  }
};

/**
 * 执行复制歌词菜单项
 * @param key - 复制类型键名
 */
const onCopyMenuSelect = (key: string): void => {
  if (key === "select") copyOpen.value = true;
  else if (key === "text") void copy(false, false);
  else if (key === "textTranslation") void copy(true, false);
  else if (key === "timedText") void copy(false, true);
  else if (key === "timedTranslation") void copy(true, true);
};

/**
 * 复制当前版本的正文，按所选格式附加翻译或时间轴
 * @param translation - 是否附带翻译
 * @param timestamps - 是否附带行时间戳
 */
const copy = async (translation: boolean, timestamps: boolean): Promise<void> => {
  await copyText(buildClipboardLyric(preview.value.lines, translation, timestamps));
};
watch(
  () => props.candidate.id,
  () => {
    effectOpen.value = false;
    copyOpen.value = false;
  },
);
</script>
<template>
  <section
    class="flex min-h-0 min-w-0 flex-col rounded-xl border border-solid border-outline-variant/15 bg-surface-panel"
  >
    <div class="shrink-0 p-4 border-b border-solid border-outline-variant/15">
      <h3 class="m-0 text-xl font-semibold">{{ sourceLabel }}</h3>
      <div class="mt-2 flex flex-wrap gap-1.5">
        <STag size="small" :type="matchQuality === 'perfect' ? 'success' : 'default'">
          {{ t("lyricManager.matchQuality." + matchQuality) }}
        </STag>
        <STag size="small">{{ t("lyricManager.sourceOffset", { value: sourceOffset }) }}</STag>
        <STag v-if="versionOffset !== null" size="small">
          {{ t("lyricManager.versionOffsetTag", { value: versionOffset }) }}
        </STag>
        <STag v-if="inUse" type="primary" size="small">{{ t("lyricManager.inUse") }}</STag>
        <STag size="small">{{ candidate.format.toUpperCase() }}</STag>
        <STag v-if="lrcnVersion" size="small">v{{ lrcnVersion }}</STag>
        <STag size="small">
          {{ t(hasWords ? "lyricManager.wordTiming" : "lyricManager.lineTiming") }}
        </STag>
        <STag v-if="generatedTranslation" type="primary" size="small">
          {{ t("lyricManager.completeTranslation") }}
        </STag>
        <STag v-if="generatedPronunciation" type="primary" size="small">
          {{ t("lyricManager.completePronunciation") }}
        </STag>
        <STag v-for="tag in featureTags" :key="tag" type="primary" size="small">
          {{ t("lyricManager." + tag) }}
        </STag>
      </div>
      <div v-if="!searchPreview" class="mt-4 flex flex-wrap gap-2">
        <SButton v-if="selected" variant="secondary" :loading="loading" @click="emit('unpin')">
          <template #icon><IconLucidePinOff /></template>
          {{ t("lyricManager.unpinVersion") }}
        </SButton>
        <div v-else class="flex items-stretch">
          <SButton
            type="primary"
            class="!rounded-r-none"
            :disabled="!candidate.content"
            :loading="loading"
            @click="confirmed ? emit('pin') : emit('confirm')"
          >
            <template #icon>
              <IconLucidePin v-if="confirmed" />
              <IconLucideCheckCircle2 v-else />
            </template>
            {{ t(confirmed ? "lyricManager.pinVersion" : "lyricManager.confirmVersion") }}
          </SButton>
          <SDropdownMenu
            :items="[
              {
                key: confirmed ? 'unconfirm' : 'pin',
                label: t(confirmed ? 'lyricManager.unconfirmVersion' : 'lyricManager.pinVersion'),
              },
            ]"
            align="end"
            @select="confirmed ? emit('unconfirm') : emit('pin')"
          >
            <template #trigger>
              <SButton
                type="primary"
                class="!rounded-l-none !px-2 !border-0 !border-l !border-solid !border-on-primary/30 focus:!shadow-none focus:!outline-none focus-visible:!outline-2 focus-visible:!outline-offset-[-3px] focus-visible:!outline-on-primary"
                :disabled="loading || !candidate.content"
                :aria-label="t('lyricManager.moreActions')"
              >
                <IconLucideChevronDown class="size-4" />
              </SButton>
            </template>
          </SDropdownMenu>
        </div>
        <SDropdownMenu
          :items="searchMenuItems"
          side="bottom"
          align="start"
          @select="onSearchMenuSelect"
        >
          <template #trigger>
            <SButton variant="secondary" :disabled="candidate.origin === 'manual'">
              <template #icon><IconLucideSearch /></template>
              {{ t("lyricManager.replaceVersion") }}
              <IconLucideChevronDown class="size-4" />
            </SButton>
          </template>
        </SDropdownMenu>
        <SDropdownMenu
          :items="actionMenuItems"
          side="bottom"
          align="end"
          @select="onActionMenuSelect"
        >
          <template #trigger>
            <SButton variant="secondary" circle :title="t('lyricManager.moreActions')">
              <template #icon><IconLucideEllipsis /></template>
            </SButton>
          </template>
        </SDropdownMenu>
        <SButton
          v-if="candidate.local && lrcnVersion?.startsWith('2.')"
          type="warning"
          variant="secondary"
          :loading="loading"
          @click="emit('convert')"
        >
          {{ t("lyricManager.convertVersion") }}
        </SButton>
      </div>
    </div>
    <div class="shrink-0 border-b border-solid border-outline-variant/15 p-4">
      <div class="text-xs font-medium text-on-surface-variant/65">
        {{ t("lyricManager.sourceDetails") }}
      </div>
      <div class="mt-2 font-semibold leading-snug break-words">
        {{ candidate.sourceTrack?.title || candidate.filename }}
      </div>
      <div class="mt-1 text-xs text-on-surface-variant/70">
        {{ candidate.sourceTrack?.artists.join(" / ") || t("lyricManager.sourceMetadataUnknown") }}
      </div>
      <div class="mt-1 truncate text-xs text-on-surface-variant/55">
        {{ candidate.sourceTrack?.album }}
      </div>
      <dl class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs">
        <dt class="text-on-surface-variant/55">{{ t("lyricManager.trackId") }}</dt>
        <dd class="m-0 truncate">
          {{
            candidate.sourceTrack?.id ||
            candidate.extra?.id ||
            candidate.extra?.mid ||
            candidate.extra?.hash ||
            "—"
          }}
        </dd>
        <dt class="text-on-surface-variant/55">{{ t("lyricManager.filename") }}</dt>
        <dd class="m-0 break-all">{{ candidate.filename }}</dd>
        <template v-if="candidate.importedAt">
          <dt class="text-on-surface-variant/55">{{ t("lyricManager.updatedAt") }}</dt>
          <dd class="m-0">{{ new Date(candidate.importedAt).toLocaleString() }}</dd>
        </template>
      </dl>
    </div>
    <div class="flex shrink-0 items-center justify-between gap-2 px-4 pt-3">
      <h4 class="m-0 font-medium">{{ t("lyricManager.preview") }}</h4>
      <div class="flex flex-wrap justify-end gap-1">
        <SButton v-if="searchPreview" variant="ghost" size="small" @click="emit('edit')">
          {{ t("lyricManager.optimize") }}
        </SButton>
        <SButton
          variant="ghost"
          size="small"
          :disabled="preview.error || !preview.lines.length"
          @click="effectOpen = true"
        >
          <template #icon><IconLucidePlay /></template>
          {{ t("lyricManager.previewSource") }}
        </SButton>
        <SDropdownMenu :items="copyMenuItems" side="bottom" align="end" @select="onCopyMenuSelect">
          <template #trigger>
            <SButton
              variant="ghost"
              circle
              size="small"
              :disabled="preview.error || !preview.lines.length"
              :title="t('player.copyLyric.copy')"
            >
              <template #icon><IconLucideCopy /></template>
            </SButton>
          </template>
        </SDropdownMenu>
      </div>
    </div>
    <SVirtualList class="min-h-0 flex-1 px-4 py-2" :items="preview.lines" :item-height="48">
      <template #default="{ item }">
        <div class="flex gap-3 py-1.5">
          <time class="w-16 shrink-0 pt-1 text-xs tabular-nums text-on-surface-variant/55">
            {{ formatTime(item.startTime) }}
          </time>
          <div class="min-w-0 flex-1">
            <div class="line-clamp-2 font-medium">
              {{ item.words.map((word) => word.word).join("") }}
            </div>
            <div
              v-if="item.translatedLyric"
              class="mt-0.5 whitespace-pre-wrap break-words text-xs leading-4 text-on-surface-variant/65"
            >
              {{ item.translatedLyric }}
            </div>
            <div
              v-if="item.romanLyric"
              class="whitespace-pre-wrap break-words text-xs leading-4 text-on-surface-variant/55"
            >
              {{ item.romanLyric }}
            </div>
          </div>
        </div>
      </template>
      <template #empty>
        <div class="p-6 text-center text-on-surface-variant/60">
          {{ t(preview.error ? "lyricManager.previewFailed" : "lyricManager.noMatchResults") }}
        </div>
      </template>
    </SVirtualList>
  </section>
  <LyricPreviewDialog
    v-if="effectOpen"
    :key="candidate.id"
    v-model:open="effectOpen"
    :track="track"
    :candidate="candidate"
    :lines="preview.lines"
  />
  <CopyLyricsDialog
    v-if="copyOpen"
    v-model:open="copyOpen"
    :lyric-lines="preview.lines"
    :track="track"
    :raw-content="candidate.content"
  />
</template>
