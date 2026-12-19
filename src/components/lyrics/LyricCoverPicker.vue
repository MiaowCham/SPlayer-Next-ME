<script setup lang="ts">
import type { Track } from "@shared/types/player";
import type { LyricMatchCandidate, LyricSearchSong } from "@shared/types/lyrics";
import { isPlatform, PLATFORM_SHORT_NAME } from "@shared/types/platform";
import { useTrackArtwork, type MotionProvider } from "@/composables/useTrackArtwork";
import { searchLyricVersions } from "@/services/lyric/sourceSearch";

const props = defineProps<{ track: Track; candidates: LyricMatchCandidate[] }>();
const { t } = useI18n();
const open = ref(false);
const choice = useTrackArtwork(() => props.track);
const covers = shallowRef<{ label: string; cover: string; coverOriginal?: string }[]>([]);
const loading = ref(false);
const providers = { am: "AM", ncm: "NCM" } satisfies Record<MotionProvider, string>;
const sources = Object.keys(providers) as MotionProvider[];
const previews = ref<Partial<Record<MotionProvider, string>>>({});
const pending = ref(false);
const focused = useWindowFocus();
const hasAvailableMotion = computed(() => sources.some((id) => Boolean(previews.value[id])));
const selected = computed(() => {
  if (choice.value.disableMotion) return "off";
  if (choice.value.motionSource) return choice.value.motionSource;
  if (!pending.value && !hasAvailableMotion.value) return "off";
  return "default";
});
type Option = { id: MotionProvider | "default" | "off"; label: string; src?: string };
const options = computed<Option[]>(() => [
  { id: "off", label: t("lyricManager.coverNone") },
  ...sources
    .filter((id) => previews.value[id] || selected.value === id)
    .map((id) => ({ id, label: providers[id], src: previews.value[id] })),
  { id: "default", label: t("lyricManager.coverDefault") },
]);

watch(open, async (visible, _, onCleanup) => {
  previews.value = {};
  if (!visible) return;
  let valid = true;
  onCleanup(() => {
    valid = false;
  });
  pending.value = true;
  const track = toRaw(props.track);
  await Promise.allSettled(
    sources.map(async (id) => {
      const src = await window.api.motionCover.resolve(track, id, true);
      if (valid && src) previews.value[id] = src;
    }),
  );
  if (valid) pending.value = false;
});

/** 保存单曲动态来源，默认选项继续跟随全局设置 */
const selectMotion = (id: Option["id"]) => {
  choice.value = {
    ...choice.value,
    disableMotion: id === "off",
    motionSource: id === "default" || id === "off" ? undefined : id,
  };
};
watch(
  () => props.track,
  () => {
    open.value = false;
  },
);
watch([open, () => props.candidates], async ([visible], _, onCleanup) => {
  if (!visible) return;
  let valid = true;
  onCleanup(() => {
    valid = false;
  });
  covers.value = [];
  loading.value = true;
  const seen = new Set<string>();
  await Promise.allSettled(
    props.candidates.map(async (item) => {
      const origin = item.origin === "amll" ? item.platform : item.origin;
      if (!origin || (!isPlatform(origin) && origin !== "appleMusic")) return;
      const song = item.sourceTrack;
      const id = song?.id || item.extra?.id || item.extra?.hash;
      if (!id || seen.has(origin + id)) return;
      seen.add(origin + id);
      let resolved: LyricSearchSong | undefined = song;
      if (!song?.cover) {
        const keyword = [
          song?.title || props.track.title,
          song?.artists[0] || props.track.artists[0]?.name,
        ]
          .filter(Boolean)
          .join(" ");
        const page = await searchLyricVersions({ origin }, keyword, 0);
        resolved = page.items.find((entry) => entry.id === id || entry.mid === id);
      }
      const cover = resolved?.cover;
      if (!valid || !cover || covers.value.some((item) => item.cover === cover)) return;
      const label = origin === "appleMusic" ? "AM" : PLATFORM_SHORT_NAME[origin];
      covers.value = [...covers.value, { label, cover, coverOriginal: resolved?.coverOriginal }];
    }),
  );
  if (valid) loading.value = false;
});

/**
 * 保存静态封面，保留独立的动态封面偏好
 * @param item - 不传时恢复曲目默认封面
 */
const selectCover = (item?: (typeof covers.value)[number]) => {
  choice.value = {
    disableMotion: choice.value.disableMotion,
    motionSource: choice.value.motionSource,
    ...item,
  };
};
</script>

<template>
  <button
    type="button"
    class="size-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border-0 bg-surface p-0 relative group"
    :aria-label="t('lyricManager.chooseCover')"
    @click="open = true"
  >
    <SImg v-if="choice.cover || track.cover" :src="choice.cover || track.cover" class="size-full" />
    <IconLucideDisc3 v-else class="size-10 text-on-surface-variant/40" />
    <span
      aria-hidden="true"
      class="absolute inset-0 grid place-items-center bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      <IconLucideEdit class="size-5" />
    </span>
  </button>
  <SDialog
    v-model:open="open"
    :title="t('lyricManager.chooseCover')"
    :description="track.title"
    width="min(640px,90vw)"
  >
    <div class="flex flex-col gap-3">
      <strong>{{ t("lyricManager.dynamicCover") }}</strong>
      <div class="flex flex-wrap gap-3">
        <button
          v-for="entry in options"
          :key="entry.id"
          type="button"
          class="w-28 flex flex-col items-center gap-1.5 cursor-pointer border-0 bg-transparent p-0 text-sm text-on-surface"
          :aria-pressed="selected === entry.id"
          @click="selectMotion(entry.id)"
        >
          <span
            class="aspect-square w-full grid place-items-center overflow-hidden rounded-xl bg-surface-panel border-2 border-solid"
            :class="selected === entry.id ? 'border-primary' : 'border-transparent'"
          >
            <video
              v-if="open && focused && entry.src"
              :src="entry.src"
              autoplay
              muted
              loop
              playsinline
              class="size-full object-cover"
              @error="delete previews[entry.id as MotionProvider]"
            />
            <span
              v-else-if="entry.id === 'off'"
              class="w-1/2 h-0.5 -rotate-45 bg-on-surface-variant/50"
            />
            <IconLucideDisc3 v-else class="size-8 text-on-surface-variant" />
          </span>
          {{ entry.label }}
        </button>
        <IconLucideLoaderCircle v-if="pending" class="size-5 animate-spin self-center" />
      </div>
      <strong>{{ t("lyricManager.staticCover") }}</strong>
      <div class="flex flex-wrap gap-3">
        <button
          v-for="entry in [undefined, ...covers]"
          :key="entry?.cover || 'default'"
          type="button"
          class="w-24 flex flex-col items-center gap-2 cursor-pointer rounded-lg border-solid border p-1.5 text-sm"
          :class="
            choice.cover === entry?.cover
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-transparent bg-surface-panel text-on-surface'
          "
          @click="selectCover(entry)"
        >
          <SImg
            v-if="entry || track.cover"
            :src="entry?.cover || track.cover"
            class="aspect-square w-full rounded-md"
          />
          <IconLucideDisc3 v-else class="size-20" />
          {{ entry?.label || t("lyricManager.coverDefault") }}
        </button>
        <IconLucideLoaderCircle v-if="loading" class="size-5 animate-spin self-center" />
      </div>
    </div>
  </SDialog>
</template>
