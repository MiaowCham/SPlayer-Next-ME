<script setup lang="ts">
import type { Component } from "vue";
import type { SettingItem } from "@/types/settings-schema";
import { useSettingModel } from "@/settings/useSettingModel";
import { dialog } from "@/composables/useDialog";

const props = defineProps<{
  item: SettingItem;
  highlightKey?: string;
  /** 行首图标，供一级菜单内联展示的分区使用 */
  icon?: Component;
  /** 一级菜单中为无图标的隐藏子项预留图标空位，保证文字起点一致 */
  iconGap?: boolean;
  /** 作为关联分组的子项嵌入父级卡片，不再单独成卡 */
  embedded?: boolean;
}>();

const { t } = useI18n();

const { model, setValue } = useSettingModel(props.item.binding);
const usesSystemConfig =
  props.item.binding?.store === "settings" && props.item.binding.path.startsWith("system.");
const inputVersion = ref(0);
const pendingPreview = shallowRef<{ value: number | string }>();
let submission = 0;

/**
 * 保存成功后执行设置项附带的操作
 * @param next - 控件提交的新值
 */
const applyChange = async (next: unknown): Promise<void> => {
  const request = ++submission;
  if (props.item.type === "number" && next === null && typeof model.value === "number") {
    inputVersion.value++;
    return;
  }
  const cfg = props.item.confirm;
  if (cfg && (!cfg.when || cfg.when(next))) {
    const confirmed = await dialog.confirm({
      title: cfg.titleKey ? t(cfg.titleKey) : undefined,
      content: t(cfg.contentKey),
      type: cfg.type ?? "warning",
      confirmText: cfg.confirmTextKey ? t(cfg.confirmTextKey) : undefined,
      cancelText: cfg.cancelTextKey ? t(cfg.cancelTextKey) : undefined,
    });
    if (!confirmed) {
      if (request === submission) inputVersion.value++;
      return;
    }
  }
  if (await setValue(next)) {
    await props.item.action?.(next);
  } else if (request === submission) {
    inputVersion.value++;
  }
};

/**
 * 保留交互控件的最新预览，直到对应的保存结束
 * @param value - 控件确认提交的值
 */
const commitPreview = async (value: number | string): Promise<void> => {
  const pending = { value };
  pendingPreview.value = pending;
  try {
    await applyChange(value);
  } finally {
    if (pendingPreview.value === pending) pendingPreview.value = undefined;
  }
};

const selectOptions = computed(() =>
  (props.item.options ?? [])
    .filter((o) => o.visible?.() ?? true)
    .map((o) => ({
      value: o.value,
      label: o.label ?? (o.labelKey ? t(o.labelKey) : String(o.value)),
    })),
);

const isChildrenActive = computed(() => {
  if (props.item.childrenCondition) return props.item.childrenCondition();
  return model.value === true;
});

/** 当前应展示的隐藏子项，用于决定父项是否与子项连成一张卡片 */
const hasChildren = computed(
  () =>
    Boolean(props.item.children?.length) &&
    (!props.item.hideChildren || isChildrenActive.value) &&
    Boolean(props.item.children?.some((child) => !child.visible || child.visible())),
);

const isDisabled = computed(() => props.item.disabled?.() ?? false);
const isDimmed = computed(() => props.item.dimmed?.() ?? false);
const isVisible = computed(() => props.item.visible?.() ?? true);

const descriptionText = computed(() =>
  t(props.item.descriptionKey ?? `settings.${props.item.key}.description`),
);
</script>

<template>
  <div v-if="isVisible" :id="`setting-${item.key}`">
    <component
      :is="item.component"
      v-if="item.type === 'custom' && item.fullWidth && item.component"
      v-bind="item.componentProps"
      class="transition-all duration-300"
      :class="highlightKey === item.key ? 'animate-highlight-pulse' : ''"
    />
    <div
      v-else
      class="flex items-center justify-between gap-4 bg-surface-panel border border-solid border-outline-variant/15 px-4 transition-all duration-300"
      :class="[
        highlightKey === item.key ? 'animate-highlight-pulse' : '',
        embedded ? 'rounded-none border-0 bg-transparent py-3' : 'py-3.5',
        !embedded && hasChildren ? 'rounded-t-xl' : '',
        !embedded && !hasChildren ? 'rounded-xl' : '',
        isDimmed ? 'pointer-events-none opacity-50' : '',
      ]"
    >
      <component :is="icon" v-if="icon" class="size-5 shrink-0 text-on-surface-variant" />
      <span v-else-if="iconGap" class="size-5 shrink-0" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 text-base">
          <span>{{ t(`settings.${item.key}.label`) }}</span>
          <STag v-if="item.tag" :type="item.tag.type ?? 'primary'">
            {{ item.tag.text }}
          </STag>
        </div>
        <div v-if="!item.hideDescription" class="text-sm text-on-surface-variant/70 mt-0.5">
          {{ descriptionText }}
        </div>
      </div>

      <div class="shrink-0 w-50 flex justify-end">
        <SSwitch
          v-if="item.type === 'switch'"
          :model-value="model"
          :disabled="isDisabled"
          @update:model-value="applyChange($event)"
        />
        <SSelect
          v-else-if="item.type === 'select'"
          :model-value="model"
          :options="selectOptions"
          :disabled="isDisabled"
          @update:model-value="applyChange($event)"
        />
        <SSlider
          v-else-if="item.type === 'slider'"
          :model-value="pendingPreview?.value ?? model"
          :min="item.min ?? 0"
          :max="item.max ?? 100"
          :step="item.step ?? 1"
          :marks="item.marks"
          :disabled="isDisabled"
          class="w-full"
          :thumb-size="14"
          :track-height="4"
          always-show-thumb
          show-popover
          @change="!usesSystemConfig && applyChange($event)"
          @update:model-value="usesSystemConfig && commitPreview($event)"
        >
          <template #popover="{ value }">{{ value }}{{ item.unit }}</template>
        </SSlider>
        <SColor
          v-else-if="item.type === 'color'"
          :model-value="pendingPreview?.value ?? model"
          :disabled="isDisabled"
          :show-alpha="item.showAlpha"
          :format="item.colorFormat"
          @change="!usesSystemConfig && applyChange($event)"
          @update:model-value="usesSystemConfig ? commitPreview($event) : applyChange($event)"
        />
        <SButton
          v-else-if="item.type === 'button'"
          type="primary"
          variant="secondary"
          size="small"
          @click="item.action?.()"
        >
          {{ t(`settings.${item.key}.label`) }}
        </SButton>
        <SNumberInput
          v-else-if="item.type === 'number'"
          :key="'number-' + inputVersion"
          :model-value="model"
          :min="item.min"
          :max="item.max"
          :step="item.step"
          :unit="item.unit"
          :placeholder="item.placeholderKey ? t(item.placeholderKey) : ''"
          :disabled="isDisabled"
          update-on="blur"
          class="w-full"
          @update:model-value="applyChange($event)"
        />
        <SInput
          v-else-if="item.type === 'text'"
          :key="'text-' + inputVersion"
          :type="item.secret ? 'password' : 'text'"
          :model-value="model"
          :placeholder="item.placeholderKey ? t(item.placeholderKey) : ''"
          :disabled="isDisabled"
          update-on="blur"
          clearable
          class="w-full"
          @update:model-value="applyChange($event)"
        />
        <component
          :is="item.component"
          v-else-if="item.type === 'custom' && item.component"
          v-bind="item.componentProps"
          :model-value="model"
          @update:model-value="setValue"
        />
      </div>
    </div>
    <div
      v-if="hasChildren"
      class="divide-y divide-outline-variant/15 overflow-hidden rounded-b-xl border border-t-0 border-solid border-outline-variant/15 bg-surface-panel transition-opacity duration-200"
      :class="isChildrenActive ? '' : 'pointer-events-none opacity-50'"
    >
      <SettingsItem
        v-for="child in item.children"
        :key="child.key"
        :item="child"
        :highlight-key="highlightKey"
        :icon-gap="iconGap || Boolean(icon)"
        embedded
      />
    </div>
  </div>
</template>
