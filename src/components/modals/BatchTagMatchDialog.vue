<script setup lang="ts">
import type { Track } from "@shared/types/player";
import { ALL_PLATFORMS, PLATFORM_SHORT_NAME, type Platform } from "@shared/types/platform";
import type { TagEditRequest } from "@shared/types/tagEditor";
import { useStatusStore } from "@/stores/status";
import { searchSongs } from "@/apis/search";
import { rankTagCandidates, type RankedTagCandidate } from "@/utils/tagMatch";
import * as player from "@/core/player";
import { toast } from "@/composables/useToast";

const props = defineProps<{
  open: boolean;
  tracks: Track[];
  title?: string;
}>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();

const { t } = useI18n();

type RowStatus = "idle" | "matching" | "matched" | "noMatch" | "failed";

interface MatchRow {
  path: string;
  track: Track;
  checked: boolean;
  status: RowStatus;
  candidates: RankedTagCandidate[];
  selectedIndex: number;
}

const platform = ref<Platform>(useStatusStore().searchPlatform);
const platformOptions = ALL_PLATFORMS.map((key) => ({
  value: key,
  label: PLATFORM_SHORT_NAME[key],
}));

const overwrite = ref(true);
const matchCover = ref(true);
const matchLyrics = ref(false);
const matching = ref(false);
const applying = ref(false);
const rows = ref<MatchRow[]>([]);

let runToken = 0;

const editableTracks = computed(() => props.tracks.filter((track) => track.path && !track.cuePath));
const skippedCount = computed(() => props.tracks.length - editableTracks.value.length);
const matchedRows = computed(() =>
  rows.value.filter(
    (row) => row.checked && row.status === "matched" && row.candidates[row.selectedIndex],
  ),
);
const canApply = computed(() => !matching.value && !applying.value && matchedRows.value.length > 0);

/** 根据当前可编辑曲目列表初始化匹配行 */
const resetRows = (): void => {
  rows.value = editableTracks.value.map((track) => ({
    path: track.path!,
    track,
    checked: false,
    status: "idle",
    candidates: [],
    selectedIndex: 0,
  }));
};

watch(
  () => [props.open, props.tracks] as const,
  ([open]) => {
    runToken++;
    matching.value = false;
    applying.value = false;
    if (open) resetRows();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  runToken++;
});

/** 并发限制为 3 执行批量联网匹配，关闭弹窗或重新匹配时自动取消 */
const startMatch = async (): Promise<void> => {
  if (!rows.value.length || applying.value) return;
  const token = ++runToken;
  const targetPlatform = platform.value;
  matching.value = true;
  for (const row of rows.value) {
    row.status = "matching";
    row.checked = false;
    row.candidates = [];
    row.selectedIndex = 0;
  }

  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (cursor < rows.value.length && token === runToken) {
      const row = rows.value[cursor++];
      const artistText = row.track.artists
        .map((artist) => artist.name)
        .filter(Boolean)
        .join(" ");
      const keyword = `${row.track.title.trim()} ${artistText.trim()}`.trim();
      if (!keyword) {
        row.status = "noMatch";
        continue;
      }
      try {
        const result = await searchSongs(targetPlatform, keyword, 0, 5);
        if (token !== runToken) return;
        const ranked = rankTagCandidates(result.items, {
          title: row.track.title,
          artist: artistText,
          album: row.track.album?.name,
          durationMs: row.track.duration,
        });
        row.candidates = ranked;
        row.selectedIndex = 0;
        if (ranked.length > 0) {
          row.status = "matched";
          row.checked = true;
        } else {
          row.status = "noMatch";
        }
      } catch {
        if (token !== runToken) return;
        row.status = "failed";
      }
    }
  };

  const count = Math.min(3, rows.value.length);
  await Promise.all(Array.from({ length: count }, () => worker()));
  if (token === runToken) matching.value = false;
};

/** 构造候选下拉项文案 */
const candidateOptions = (row: MatchRow) =>
  row.candidates.map((candidate, index) => {
    const artist = candidate.track.artists.map((item) => item.name).join("/");
    const album = candidate.track.album?.name ? ` · ${candidate.track.album.name}` : "";
    return {
      value: index,
      label: `${candidate.track.title} - ${artist}${album}`,
    };
  });

/** 判断字符串字段是否为空（用于仅填充空白模式） */
const isBlank = (value?: string): boolean => !value?.trim();

/** 将选中的匹配结果批量写入文件标签 */
const applySelected = async (): Promise<void> => {
  const targets = matchedRows.value;
  if (!targets.length || applying.value) return;
  const targetPlatform = platform.value;
  applying.value = true;
  try {
    const edits: TagEditRequest[] = await Promise.all(
      targets.map(async (row) => {
        const online = row.candidates[row.selectedIndex].track;
        const edit: TagEditRequest = { path: row.path };
        if (overwrite.value || isBlank(row.track.title)) edit.title = online.title;
        const origArtist = row.track.artists
          .map((artist) => artist.name)
          .filter(Boolean)
          .join("/");
        const nextArtist = online.artists.map((artist) => artist.name).join("/");
        if (nextArtist && (overwrite.value || isBlank(origArtist))) edit.artist = nextArtist;
        if (online.album?.name && (overwrite.value || isBlank(row.track.album?.name))) {
          edit.album = online.album.name;
        }
        if (matchCover.value) {
          const coverUrl = online.coverOriginal ?? online.cover;
          if (coverUrl && /^https?:\/\//i.test(coverUrl)) edit.coverUrl = coverUrl;
        }
        if (matchLyrics.value) {
          const lookupId = targetPlatform === "qqmusic" ? (online.extId ?? online.id) : online.id;
          try {
            const resp = await window.api.lyrics.matchById(targetPlatform, lookupId);
            if (resp.ok && resp.data?.content) edit.lyrics = resp.data.content;
          } catch {
            // 单曲歌词拉取失败不阻断其余标签写入
          }
        }
        return edit;
      }),
    );

    const outcomes = await player.saveTrackTags(edits);
    if (!outcomes) {
      toast.error(t("batchTagMatch.saveFailed"));
      return;
    }
    const okCount = outcomes.filter((item) => item.success).length;
    const failCount = outcomes.length - okCount;
    if (failCount === 0) {
      toast.success(t("batchTagMatch.saveSuccess", { count: okCount }));
      emit("update:open", false);
    } else if (okCount > 0) {
      toast.warning(t("batchTagMatch.savePartial", { ok: okCount, fail: failCount }));
    } else {
      toast.error(t("batchTagMatch.saveFailed"));
    }
  } catch {
    toast.error(t("batchTagMatch.saveFailed"));
  } finally {
    applying.value = false;
  }
};
</script>

<template>
  <SDialog
    :open="open"
    :title="title ? `${t('batchTagMatch.title')} · ${title}` : t('batchTagMatch.title')"
    :description="t('batchTagMatch.description')"
    width="min(760px, 92vw)"
    @update:open="emit('update:open', $event)"
  >
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <div class="flex items-center gap-2">
          <span class="text-xs text-on-surface-variant shrink-0">
            {{ t("batchTagMatch.platform") }}
          </span>
          <SSelect
            v-model="platform"
            :options="platformOptions"
            size="small"
            class="w-28"
            :disabled="matching || applying"
          />
        </div>
        <SCheckbox v-model:checked="overwrite" size="small" :disabled="applying">
          {{ t("batchTagMatch.overwrite") }}
        </SCheckbox>
        <SCheckbox v-model:checked="matchCover" size="small" :disabled="applying">
          {{ t("batchTagMatch.matchCover") }}
        </SCheckbox>
        <SCheckbox v-model:checked="matchLyrics" size="small" :disabled="applying">
          {{ t("batchTagMatch.matchLyrics") }}
        </SCheckbox>
        <div class="flex-1" />
        <SButton
          type="primary"
          variant="secondary"
          size="small"
          :loading="matching"
          :disabled="!rows.length || applying"
          @click="startMatch"
        >
          {{ matching ? t("batchTagMatch.matching") : t("batchTagMatch.startMatch") }}
        </SButton>
      </div>

      <div v-if="skippedCount > 0" class="text-xs text-on-surface-variant/70">
        {{ t("batchTagMatch.skippedCount", { count: skippedCount }) }}
      </div>

      <div
        v-if="!rows.length"
        class="py-8 text-center text-sm text-on-surface-variant/60 rounded-xl bg-surface-panel"
      >
        {{ t("batchTagMatch.noEditableTracks") }}
      </div>

      <div v-else class="max-h-[50vh] overflow-y-auto flex flex-col gap-2 pr-1">
        <div
          v-for="row in rows"
          :key="row.path"
          class="flex items-center gap-3 rounded-lg bg-surface-panel border border-solid border-primary/8 px-3 py-2"
        >
          <SCheckbox
            v-model:checked="row.checked"
            size="small"
            :disabled="row.status !== 'matched' || applying"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-sm text-on-surface truncate">
                {{ row.track.title }}
              </span>
              <span class="text-xs text-on-surface-variant/60 truncate">
                {{ row.track.artists.map((artist) => artist.name).join(" / ") }}
              </span>
            </div>
            <div v-if="row.status === 'matched' && row.candidates.length" class="mt-1.5">
              <SSelect
                v-if="row.candidates.length > 1"
                v-model="row.selectedIndex"
                :options="candidateOptions(row)"
                size="small"
                class="w-full"
                :disabled="applying"
              />
              <div v-else class="text-xs text-primary truncate">
                {{ candidateOptions(row)[0].label }}
              </div>
            </div>
          </div>
          <span
            class="shrink-0 text-xs tabular-nums"
            :class="{
              'text-on-surface-variant/50': row.status === 'idle',
              'text-primary': row.status === 'matching' || row.status === 'matched',
              'text-warning': row.status === 'noMatch',
              'text-error': row.status === 'failed',
            }"
          >
            {{ t(`batchTagMatch.status.${row.status}`) }}
          </span>
        </div>
      </div>
    </div>

    <template #footer="{ close }">
      <SButton variant="secondary" :disabled="applying" @click="close">
        {{ t("common.cancel") }}
      </SButton>
      <SButton type="primary" :loading="applying" :disabled="!canApply" @click="applySelected">
        {{
          applying
            ? t("batchTagMatch.applying")
            : t("batchTagMatch.applySelected", { count: matchedRows.length })
        }}
      </SButton>
    </template>
  </SDialog>
</template>
