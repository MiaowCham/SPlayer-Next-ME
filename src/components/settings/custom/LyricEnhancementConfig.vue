<script setup lang="ts">
import type { AiModelState } from "@shared/types/ai";
import type { LyricDictionaryId, LyricDictionaryListStatus } from "@shared/types/lyricEnhancement";
import { useSettingsDialog } from "@/settings/useSettingsDialog";
import { formatFileSize } from "@/utils/format";
import { toast } from "@/composables/useToast";

defineOptions({ inheritAttrs: false });

const props = defineProps<{ part?: "model" | "dictionary" }>();
const { t } = useI18n();
const dialog = useSettingsDialog();
const dictOpen = ref(false);
const modelState = ref<AiModelState>({ models: [], activeModelId: null });
const dictIds: LyricDictionaryId[] = ["zh-pinyin", "yue-jyutping", "ja", "ko", "ru"];
const dictStatus = ref<LyricDictionaryListStatus>({ state: "idle", items: [] });
const pending = ref<LyricDictionaryId | null>(null);
const loading = ref(false);
const clearingCache = ref(false);
const error = ref<string | null>(null);
let unsubscribe: (() => void) | null = null;

const activeModel = computed(
  () =>
    modelState.value.models.find((model) => model.id === modelState.value.activeModelId) ?? null,
);
const dictionaries = computed(() =>
  dictIds.map((id) => ({
    id,
    ...dictStatus.value.items.find((item) => item.id === id),
  })),
);
const installedCount = computed(
  () => dictStatus.value.items.filter((item) => item.state === "ready").length,
);
const busy = computed(() => pending.value !== null || dictStatus.value.state === "downloading");

/** 通知当前播放歌词重新应用增强设置 */
const notifyEnhancementChanged = (): void => {
  window.dispatchEvent(new Event("lyric-enhancement:changed"));
};

/** 刷新当前使用模型与离线词典状态 */
const refresh = async (): Promise<void> => {
  loading.value = true;
  error.value = null;
  try {
    const [models, status] = await Promise.all([
      props.part === "dictionary" ? modelState.value : window.api.aiModel.list(),
      props.part === "model" ? dictStatus.value : window.api.lyricEnhancement.dictionaryStatus(),
    ]);
    modelState.value = models;
    dictStatus.value = status;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    loading.value = false;
  }
};

/** 打开离线词典管理弹窗并刷新磁盘状态 */
const openDictionaries = (): void => {
  dictOpen.value = true;
  void refresh();
};

/**
 * 下载并安装指定离线发音词典
 * @param id - 词典标识
 */
const downloadDictionary = async (id: LyricDictionaryId): Promise<void> => {
  pending.value = id;
  error.value = null;
  try {
    const result = await window.api.lyricEnhancement.downloadDictionary(id);
    dictStatus.value = result;
    const item = result.items.find((entry) => entry.id === id);
    if (item?.error) {
      error.value = item.error;
      toast.error(item.error);
    } else if (item?.state === "ready") {
      notifyEnhancementChanged();
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    pending.value = null;
  }
};

/** 取消正在进行的词典下载 */
const cancelDownload = async (): Promise<void> => {
  try {
    dictStatus.value = await window.api.lyricEnhancement.cancelDictionaryDownload();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  }
};

/**
 * 移除已安装的指定离线词典
 * @param id - 词典标识
 */
const removeDictionary = async (id: LyricDictionaryId): Promise<void> => {
  error.value = null;
  try {
    dictStatus.value = await window.api.lyricEnhancement.removeDictionary(id);
    notifyEnhancementChanged();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  }
};

/** 清除歌词增强缓存 */
const clearCache = async (): Promise<void> => {
  clearingCache.value = true;
  error.value = null;
  try {
    await window.api.lyricEnhancement.clearCache();
    notifyEnhancementChanged();
    toast.success(t("settings.lyricEnhancement.cacheCleared"));
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    clearingCache.value = false;
  }
};

/** 再次进入模型配置时也触发设置页定位 */
const openModels = async (): Promise<void> => {
  if (dialog.initialHighlight.value === "aiModelConfig") {
    dialog.initialHighlight.value = undefined;
    await nextTick();
  }
  dialog.show("servicesMore", "aiModelConfig");
};

onMounted(() => {
  if (
    props.part !== "model" &&
    typeof window.api.lyricEnhancement.onDictionaryStatus === "function"
  ) {
    unsubscribe = window.api.lyricEnhancement.onDictionaryStatus((next) => {
      dictStatus.value = next;
    });
  }
  void refresh();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  unsubscribe = null;
});
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <div
      v-if="part !== 'dictionary'"
      class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-solid border-outline-variant/15 bg-surface-panel px-4 py-3.5"
    >
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 text-base text-on-surface">
          <span>{{ t("settings.lyricEnhancement.modelTitle") }}</span>
        </div>
        <div class="mt-0.5 truncate text-sm text-on-surface-variant/70">
          {{
            activeModel
              ? `${activeModel.name} · ${activeModel.model}`
              : t("settings.lyricEnhancement.noModel")
          }}
        </div>
      </div>
      <SButton type="primary" variant="secondary" size="small" @click="openModels">
        {{ t("settings.lyricEnhancement.configureModel") }}
      </SButton>
    </div>

    <div
      v-if="part !== 'model'"
      class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-solid border-outline-variant/15 bg-surface-panel px-4 py-3.5"
    >
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 text-base text-on-surface">
          <span>{{ t("settings.lyricEnhancement.dictionaryTitle") }}</span>
        </div>
        <div class="mt-0.5 text-sm text-on-surface-variant/70">
          {{ t("settings.lyricEnhancement.dictionaryDescription") }}
          ·
          {{
            t("settings.lyricEnhancement.installedSummary", {
              installed: installedCount,
              total: dictIds.length,
            })
          }}
        </div>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <SButton type="primary" variant="secondary" size="small" @click="openDictionaries">
          {{ t("settings.lyricEnhancement.manageDictionaries") }}
        </SButton>
        <SButton variant="secondary" size="small" :loading="clearingCache" @click="clearCache">
          <template #icon><IconLucideTrash2 /></template>
          {{ t("settings.lyricEnhancement.clearCache") }}
        </SButton>
      </div>
    </div>

    <SDialog
      v-model:open="dictOpen"
      :title="t('settings.lyricEnhancement.dictionaryTitle')"
      width="560px"
    >
      <div class="flex flex-col gap-2.5">
        <SCard v-for="dict in dictionaries" :key="dict.id" variant="settings">
          <div class="flex flex-wrap items-center gap-3">
            <div class="min-w-0 flex-1">
              <div class="text-sm text-on-surface">
                {{ t(`settings.lyricEnhancement.dictionaries.${dict.id}.label`) }}
              </div>
              <div class="mt-0.5 text-xs text-on-surface-variant/70">
                {{ t(`settings.lyricEnhancement.dictionaries.${dict.id}.description`) }}
              </div>
              <div class="mt-1 text-xs text-on-surface-variant/70 tabular-nums" aria-live="polite">
                <template v-if="dict.state === 'downloading'">
                  {{ formatFileSize(dict.received ?? 0) }} / {{ formatFileSize(dict.total ?? 0) }}
                  <span v-if="dict.bytesPerSecond" class="ml-2">
                    {{ formatFileSize(dict.bytesPerSecond) }}/s
                  </span>
                </template>
                <template v-else-if="dict.state === 'ready'">
                  {{ t("settings.lyricEnhancement.installed") }}
                  <span v-if="dict.total" class="ml-2">{{ formatFileSize(dict.total) }}</span>
                </template>
                <template v-else-if="dict.state">
                  {{ t("settings.lyricEnhancement.notInstalled") }}
                  <span v-if="dict.total" class="ml-2">{{ formatFileSize(dict.total) }}</span>
                </template>
                <template v-else>{{ t("common.loading") }}</template>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <SButton
                v-if="dict.state === 'downloading'"
                variant="secondary"
                size="small"
                @click="cancelDownload"
              >
                {{ t("common.cancel") }}
              </SButton>
              <SButton
                v-else-if="dict.state === 'ready'"
                variant="secondary"
                type="error"
                size="small"
                :disabled="busy"
                @click="removeDictionary(dict.id)"
              >
                {{ t("settings.lyricEnhancement.removeDictionary") }}
              </SButton>
              <SButton
                v-else
                variant="secondary"
                type="primary"
                size="small"
                :disabled="busy || loading"
                :loading="pending === dict.id"
                @click="downloadDictionary(dict.id)"
              >
                {{ t("settings.lyricEnhancement.downloadDictionary") }}
              </SButton>
            </div>
          </div>
          <p v-if="dict.error" role="alert" class="mt-2 break-words text-xs text-error">
            {{ dict.error }}
          </p>
        </SCard>
      </div>
      <template #footer="{ close }">
        <SButton variant="secondary" @click="close">{{ t("common.close") }}</SButton>
      </template>
    </SDialog>

    <SAlert v-if="error" role="alert" type="error" class="break-all">
      {{ error }}
    </SAlert>
  </div>
</template>
