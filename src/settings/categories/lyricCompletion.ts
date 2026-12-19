import type { SettingConfirm, SettingSection } from "@/types/settings-schema";
import { useSettingsStore } from "@/stores/settings";
import { lazySetting } from "@/settings/lazySetting";
import IconLucideLanguages from "~icons/lucide/languages";

/** 读取当前歌词优化配置 */
const completion = () => useSettingsStore().system.lyric.completion;

const warning: SettingConfirm = {
  when: Boolean,
  titleKey: "settings.completionWarning.title",
  contentKey: "settings.completionWarning.content",
};

const lyricCompletion: SettingSection = {
  id: "lyricCompletion",
  icon: IconLucideLanguages,
  group: "settings.sectionGroup.lyricSourceGroup",
  tag: { text: "Alpha" },
  items: [
    {
      key: "completionModels",
      type: "custom",
      fullWidth: true,
      component: lazySetting(
        () => import("@/components/settings/custom/LyricEnhancementConfig.vue"),
      ),
      componentProps: { part: "model" },
    },
    {
      key: "completionTranslationEnabled",
      headingKey: "settings.completionTranslationEnabled.heading",
      type: "switch",
      binding: { store: "settings", path: "system.lyric.completion.translationEnabled" },
      confirm: warning,
      tag: { text: "Alpha" },
    },
    {
      key: "completionTranslationAuto",
      type: "switch",
      binding: { store: "settings", path: "system.lyric.completion.translationAuto" },
      disabled: () => !completion().translationEnabled,
    },
    {
      key: "completionProvider",
      type: "select",
      binding: { store: "settings", path: "system.lyric.completion.provider" },
      options: ["google", "llm", "baidu", "deeplPublic", "deepl"].map((value) => ({
        value,
        labelKey: "settings.completionProvider." + value,
      })),
      childrenCondition: () => true,
      children: [
        {
          key: "completionServiceConfig",
          type: "custom",
          component: lazySetting(
            () => import("@/components/settings/custom/LyricTargetLanguage.vue"),
          ),
        },
      ],
    },
    {
      key: "completionPronunciationEnabled",
      headingKey: "settings.completionPronunciationEnabled.heading",
      type: "switch",
      binding: { store: "settings", path: "system.lyric.completion.pronunciationEnabled" },
      confirm: warning,
      tag: { text: "Alpha" },
    },
    {
      key: "completionPronunciationAuto",
      type: "switch",
      binding: { store: "settings", path: "system.lyric.completion.pronunciationAuto" },
      disabled: () => !completion().pronunciationEnabled,
    },
    {
      key: "completionPronunciationMode",
      type: "select",
      binding: { store: "settings", path: "system.lyric.completion.pronunciationMode" },
      options: ["dictionary", "hybrid", "llm"].map((value) => ({
        value,
        labelKey: "settings.completionPronunciationMode." + value,
      })),
    },
    {
      key: "completionDictionary",
      componentProps: { part: "dictionary" },
      type: "custom",
      fullWidth: true,
      component: lazySetting(
        () => import("@/components/settings/custom/LyricEnhancementConfig.vue"),
      ),
      keywords: [
        "settings.lyricEnhancement.dictionaryTitle",
        "settings.lyricEnhancement.clearCache",
      ],
    },
    {
      key: "cjkSyllableMerge",
      headingKey: "settings.cjkSyllableMerge.heading",
      type: "switch",
      binding: { store: "settings", path: "lyric.cjkSyllableMerge" },
      tag: { text: "Alpha" },
      hideChildren: true,
      childrenCondition: () => useSettingsStore().lyric.cjkSyllableMerge,
      children: [
        {
          key: "cjkSyllableMatch",
          type: "slider",
          binding: { store: "settings", path: "lyric.cjkSyllableMatch" },
          min: 50,
          max: 80,
          step: 1,
          defaultValue: 70,
          unit: "%",
          marks: { 50: "50%", 70: "70%", 80: "80%" },
        },
      ],
    },
  ],
};
export default lyricCompletion;
