<script setup lang="ts">
import { useSettingsStore } from "@/stores/settings";
import { defaultCompletion } from "@shared/lyricCompletion";

const { t } = useI18n();
const settings = useSettingsStore();
const open = ref(false);
const saving = ref(false);
const draft = ref({ ...defaultCompletion });
const provider = computed(() => draft.value.provider);
const canTest = computed(() => ["google", "deepl", "deeplPublic"].includes(provider.value));
const result = ref("");
let generation = 0;
let dirty = false;

/** 只修改弹窗副本，取消时不影响播放器 */
function show() {
  draft.value = { ...defaultCompletion, ...settings.system.lyric.completion };
  result.value = "";
  open.value = true;
  dirty = false;
}

/** 修改输入后丢弃上次测试，关闭时清除凭据副本 */
watch(
  [() => draft.value.target, () => draft.value.deeplKey, open],
  () => {
    generation++;
    result.value = "";
    dirty = open.value;
    if (!open.value) draft.value = { ...defaultCompletion };
  },
  { flush: "sync" },
);

/** 验证当前草稿，语言留空时直接跟随界面 */
async function testLanguage(manual = false) {
  if (!open.value || !canTest.value || (!manual && !dirty) || result.value === "checking") return;
  dirty = false;
  const value = draft.value.target.trim();
  if (!value && !manual) return;
  const token = ++generation;
  result.value = "checking";
  try {
    const status = await window.api.lyricEnhancement.testTarget(
      provider.value,
      value || settings.locale,
      provider.value === "deepl" ? draft.value.deeplKey : undefined,
    );
    if (token === generation) result.value = status;
  } catch {
    if (token === generation) result.value = "failed";
  }
}

/** 同时提交语言和当前接口凭据，避免半成品触发自动翻译 */
async function save() {
  if (saving.value) return;
  saving.value = true;
  const data = { ...settings.system.lyric.completion, target: draft.value.target.trim() };
  if (provider.value === "deepl") data.deeplKey = draft.value.deeplKey.trim();
  if (provider.value === "baidu") {
    data.baiduAppId = draft.value.baiduAppId.trim();
    data.baiduKey = draft.value.baiduKey.trim();
  }
  try {
    if (await settings.setSystem("lyric.completion", data)) open.value = false;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <SButton type="primary" variant="secondary" size="small" @click="show">
    {{ t("common.configure") }}
  </SButton>
  <SDialog v-model:open="open" :title="t('settings.completionServiceConfig.label')" width="720px">
    <div class="flex flex-col gap-3 text-sm">
      <SCard
        variant="settings"
        class="flex items-center gap-3 border border-solid border-primary/30 bg-primary/5 p-3"
      >
        <IconLucideLanguages class="size-5 shrink-0 text-primary" />
        <div class="flex-1 font-medium">{{ t("settings.completionProvider." + provider) }}</div>
        <span
          v-if="result"
          role="status"
          class="text-xs"
          :class="
            result === 'ok'
              ? 'text-success'
              : result === 'checking'
                ? 'text-on-surface-variant'
                : 'text-error'
          "
        >
          {{ t("settings.completionTarget." + result) }}
        </span>
        <SButton
          v-if="canTest"
          variant="secondary"
          size="small"
          :loading="result === 'checking'"
          @click="testLanguage(true)"
        >
          {{ t("settings.completionTarget.test") }}
        </SButton>
      </SCard>
      <SCard v-if="provider === 'baidu'" variant="settings" class="flex flex-col gap-2 p-3">
        <div class="font-medium">{{ t("settings.completionBaiduAppId.label") }}</div>
        <SInput
          v-model="draft.baiduAppId"
          :placeholder="t('settings.completionBaiduAppId.description')"
        />
        <div class="font-medium mt-1">{{ t("settings.completionBaiduKey.label") }}</div>
        <SInput
          v-model="draft.baiduKey"
          type="password"
          :placeholder="t('settings.completionBaiduKey.description')"
        />
      </SCard>
      <SCard v-if="provider === 'deepl'" variant="settings" class="flex flex-col gap-2 p-3">
        <div class="font-medium">{{ t("settings.completionDeeplKey.label") }}</div>
        <SInput
          v-model="draft.deeplKey"
          type="password"
          :placeholder="t('settings.completionDeeplKey.description')"
          @blur="testLanguage()"
        />
      </SCard>
      <SCard variant="settings" class="flex items-center gap-4 p-3">
        <div class="min-w-0 flex-1">
          <div class="font-medium">{{ t("settings.completionTarget.label") }}</div>
          <div class="mt-0.5 text-xs text-on-surface-variant/70">
            {{ t("settings.completionTarget." + (canTest ? "description" : provider)) }}
          </div>
        </div>
        <div class="w-52 max-w-1/2">
          <SInput
            v-model="draft.target"
            :placeholder="t('settings.completionTarget.auto', { locale: settings.locale })"
            @blur="testLanguage()"
            @keydown.enter="testLanguage()"
          />
        </div>
      </SCard>
    </div>
    <template #footer="{ close }">
      <SButton variant="secondary" @click="close">{{ t("common.cancel") }}</SButton>
      <SButton type="primary" :loading="saving" @click="save">{{ t("common.save") }}</SButton>
    </template>
  </SDialog>
</template>
