<script setup lang="ts">
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { lyricCreation } from "@/utils/lyric/creation";

const media = useMediaStore();
const creation = computed(() => {
  const original = lyricCreation(media.lyricContent);
  return {
    translation:
      original.translation || media.parsedLyric.some((line) => line.generatedTranslation),
    pronunciation:
      original.pronunciation || media.parsedLyric.some((line) => line.generatedPronunciation),
  };
});
const settings = useSettingsStore();
const isChineseLocale = computed(() => settings.locale.startsWith("zh"));
/** 创作者名单按中文/西文环境选用顿号或逗号连接。 */
const lyricCreatorsText = computed(() =>
  media.lyricAuthors.join(isChineseLocale.value ? "、" : ", "),
);
/** 按创作者信息类别选择「创作者：/歌词制作：」等前缀文案。 */
const lyricCreditKey = computed(() =>
  media.lyricAuthorKind === "lyric-production"
    ? "player.lyricProduction"
    : media.lyricAuthorKind === "song-production"
      ? "player.songProduction"
      : "player.lyricCredit",
);
</script>
<template>
  <div
    v-if="media.lyricAuthors.length || creation.translation || creation.pronunciation"
    class="w-full text-left text-[max(0.5em,10px)] pointer-events-none break-words"
  >
    <div
      v-if="media.lyricAuthors.length"
      :class="{ 'pb-[1.2em]': creation.translation || creation.pronunciation }"
    >
      <strong>{{ $t(lyricCreditKey) }}</strong>
      <span v-if="!isChineseLocale">&nbsp;</span>
      <span class="font-normal">{{ lyricCreatorsText }}</span>
    </div>
    <div
      v-if="creation.translation && creation.pronunciation"
      class="flex items-center gap-1 text-[0.7em] font-normal"
    >
      <IconLucideSparkles class="size-[1em]" />
      {{ $t("lyricManager.createdTranslationAndPronunciation") }}
    </div>
    <div v-else-if="creation.translation" class="flex items-center gap-1 text-[0.7em] font-normal">
      <IconLucideSparkles class="size-[1em]" />
      {{ $t("lyricManager.createdTranslation") }}
    </div>
    <div
      v-else-if="creation.pronunciation"
      class="flex items-center gap-1 text-[0.7em] font-normal"
    >
      <IconLucideSparkles class="size-[1em]" />
      {{ $t("lyricManager.createdPronunciation") }}
    </div>
  </div>
</template>
