import lyricCompletion from "./lyricCompletion";
import type { SettingCategory } from "@/types/settings-schema";
import { useSettingsStore } from "@/stores/settings";
import AmllDbServerConfig from "@/components/settings/custom/AmllDbServerConfig.vue";
import { lazySetting } from "@/settings/lazySetting";
import LocalLyricRepoConfig from "@/components/settings/custom/LocalLyricRepoConfig.vue";
import LyricSourceOrderConfig from "@/components/settings/custom/LyricSourceOrderConfig.vue";
import LyricFormatOrderConfig from "@/components/settings/custom/LyricFormatOrderConfig.vue";
import ExcludeLyricsConfig from "@/components/settings/custom/ExcludeLyricsConfig.vue";
import DbCacheManager from "@/components/settings/custom/DbCacheManager.vue";
import IconLucideMic2 from "~icons/lucide/mic-2";
import IconLucideDatabase from "~icons/lucide/database";
import IconLucideFileText from "~icons/lucide/file-text";
import IconLucideSparkles from "~icons/lucide/sparkles";
import IconLucideFilterX from "~icons/lucide/filter-x";
import IconLucideType from "~icons/lucide/type";
import IconLucideLanguages from "~icons/lucide/languages";
import IconLucideEye from "~icons/lucide/eye";
import { ALL_PLATFORMS } from "@shared/types/platform";

/** 来源偏好选项：auto + 全部平台（来自平台总表）+ self */
const lyricSourcePreferenceOptions = [
  { value: "auto", labelKey: "settings.lyricSourcePreference.auto" },
  ...ALL_PLATFORMS.map((platform) => ({
    value: platform,
    labelKey: `settings.lyricSourcePreference.${platform}`,
  })),
  { value: "self", labelKey: "settings.lyricSourcePreference.self" },
];

/** 当前歌词引擎 */
const lyricEngine = () => useSettingsStore().lyric.engine;

const lyricCategory: SettingCategory = {
  id: "lyric",
  icon: IconLucideMic2,
  items: [
    {
      key: "managedLyrics",
      keywords: ["lyricManager.databaseTitle"],
      type: "custom",
      component: DbCacheManager,
      fullWidth: true,
      icon: IconLucideDatabase,
    },
    {
      key: "engine",
      type: "select",
      binding: { store: "settings", path: "lyric.engine" },
      options: [
        { value: "physics", labelKey: "settings.lyricEngine.physics" },
        { value: "amll", labelKey: "settings.lyricEngine.amll" },
      ],
      defaultValue: "physics",
      confirm: {
        when: (next) => next === "amll",
        titleKey: "settings.confirm.highResourceTitle",
        contentKey: "settings.confirm.highResourceContent",
        type: "warning",
      },
    },
    {
      key: "showTranslation",
      type: "switch",
      binding: { store: "settings", path: "lyric.showTranslation" },
      defaultValue: true,
    },
    {
      key: "showRomanization",
      type: "switch",
      binding: { store: "settings", path: "lyric.showRomanization" },
      defaultValue: true,
    },
  ],
  sections: [
    {
      id: "lyricContent",
      group: "settings.sectionGroup.lyricSourceGroup",
      icon: IconLucideFileText,
      items: [
        {
          key: "lyricSourcePreference",
          type: "select",
          binding: { store: "settings", path: "lyric.lyricSourcePreference" },
          options: lyricSourcePreferenceOptions,
          defaultValue: "auto",
        },
        {
          key: "preferPluginLyric",
          type: "switch",
          binding: { store: "settings", path: "lyric.preferPluginLyric" },
          defaultValue: false,
        },
        {
          key: "lyricSourceOrder",
          type: "custom",
          component: LyricSourceOrderConfig,
        },
        {
          key: "smartPreferOnline",
          type: "switch",
          binding: { store: "settings", path: "lyric.smartPreferOnline" },
          defaultValue: false,
        },
        {
          key: "lyricFormatOrder",
          type: "custom",
          component: LyricFormatOrderConfig,
        },
        {
          key: "autoGenerateWordByWord",
          type: "switch",
          binding: { store: "settings", path: "lyric.autoGenerateWordByWord" },
          defaultValue: false,
        },
        {
          key: "detectBackgroundLyrics",
          type: "switch",
          binding: { store: "settings", path: "lyric.detectBackgroundLyrics" },
          defaultValue: true,
        },
        {
          key: "chineseScriptPreference",
          type: "select",
          binding: { store: "settings", path: "lyric.chineseScriptPreference" },
          options: [
            { value: "default", labelKey: "settings.chineseScriptPreference.default" },
            { value: "simplified", labelKey: "settings.chineseScriptPreference.simplified" },
            { value: "traditional", labelKey: "settings.chineseScriptPreference.traditional" },
          ],
          defaultValue: "default",
        },
        {
          key: "normalizeNonStandardHan",
          type: "switch",
          binding: { store: "settings", path: "lyric.normalizeNonStandardHan" },
          defaultValue: true,
          tag: { text: "Beta" },
        },
      ],
    },
    {
      id: "lyricTTML",
      group: "settings.sectionGroup.lyricSourceGroup",
      icon: IconLucideSparkles,
      items: [
        {
          key: "enableOnlineTTMLLyric",
          type: "switch",
          binding: { store: "settings", path: "system.lyric.enableOnlineTTMLLyric" },
          defaultValue: false,
          tag: { text: "Beta" },
          children: [
            {
              key: "amllDbServer",
              type: "custom",
              component: AmllDbServerConfig,
              binding: { store: "settings", path: "system.lyric.amllDbServer" },
            },
          ],
        },
        {
          key: "enableAppleMusicTTMLLyric",
          type: "switch",
          binding: { store: "settings", path: "system.lyric.enableAppleMusicTTMLLyric" },
          defaultValue: false,
          tag: { text: "Beta" },
          confirm: {
            when: (next) =>
              next === true && !useSettingsStore().system.lyric.appleMusicTTMLNoticeAcknowledged,
            titleKey: "settings.appleMusicTTMLNotice.title",
            contentKey: "settings.appleMusicTTMLNotice.content",
            type: "warning",
            confirmTextKey: "settings.appleMusicTTMLNotice.confirm",
          },
          action: async (value) => {
            if (value === true) {
              await useSettingsStore().setSystem("lyric.appleMusicTTMLNoticeAcknowledged", true);
            }
          },
          children: [
            {
              key: "appleMusicTTMLConfig",
              type: "custom",
              component: lazySetting(
                () => import("@/components/settings/custom/AppleMusicTTMLConfig.vue"),
              ),
              visible: () => useSettingsStore().system.lyric.enableAppleMusicTTMLLyric,
            },
          ],
        },
        {
          key: "enableLocalLyricOverride",
          type: "switch",
          binding: { store: "settings", path: "system.localLyric.enableLocalLyricOverride" },
          defaultValue: false,
          tag: { text: "Beta" },
          children: [
            {
              key: "localLyricRepoDirs",
              type: "custom",
              component: LocalLyricRepoConfig,
              visible: () => useSettingsStore().system.localLyric.enableLocalLyricOverride,
              binding: { store: "settings", path: "system.localLyric.repoDirs" },
            },
          ],
        },
      ],
    },
    {
      id: "lyricExclude",
      icon: IconLucideFilterX,
      group: "settings.sectionGroup.lyricSourceGroup",
      items: [
        {
          key: "enableExcludeLyrics",
          type: "switch",
          binding: { store: "settings", path: "lyric.enableExcludeLyrics" },
          defaultValue: true,
          hideChildren: true,
          children: [
            {
              key: "excludeLyricsRules",
              type: "custom",
              component: ExcludeLyricsConfig,
            },
          ],
        },
      ],
    },
    lyricCompletion,
    {
      id: "lyricGeneral",
      icon: IconLucideType,
      group: "settings.sectionGroup.lyricAppearanceGroup",
      items: [
        {
          key: "adaptiveFontSize",
          type: "switch",
          binding: { store: "settings", path: "lyric.adaptiveFontSize" },
          defaultValue: true,
        },
        {
          key: "fontSize",
          type: "slider",
          binding: { store: "settings", path: "lyric.fontSize" },
          min: 12,
          max: 80,
          step: 1,
          defaultValue: 48,
          marks: { 12: "12", 48: "48", 80: "80" },
        },
        {
          key: "translationFontSizeFollowMain",
          type: "switch",
          binding: { store: "settings", path: "lyric.translationFontSizeFollowMain" },
          defaultValue: true,
        },
        {
          key: "translationFontSize",
          type: "slider",
          binding: { store: "settings", path: "lyric.translationFontSize" },
          min: 12,
          max: 48,
          step: 1,
          defaultValue: 24,
          marks: { 12: "12", 24: "24", 48: "48" },
          disabled: () => useSettingsStore().lyric.translationFontSizeFollowMain,
        },
        {
          key: "fontWeight",
          type: "slider",
          binding: { store: "settings", path: "lyric.fontWeight" },
          min: 100,
          max: 900,
          step: 100,
          defaultValue: 700,
          marks: { 100: "100", 400: "400", 700: "700", 900: "900" },
        },
        {
          key: "lyricBlendMode",
          type: "select",
          binding: { store: "settings", path: "lyric.lyricBlendMode" },
          options: [
            { value: "normal", labelKey: "settings.lyricBlendMode.normal" },
            { value: "screen", labelKey: "settings.lyricBlendMode.screen" },
            { value: "plus-lighter", labelKey: "settings.lyricBlendMode.plusLighter" },
          ],
          defaultValue: "normal",
          hideChildren: true,
          childrenCondition: () => useSettingsStore().lyric.lyricBlendMode === "plus-lighter",
          children: [
            {
              key: "plusLighterStrength",
              type: "slider",
              binding: { store: "settings", path: "lyric.plusLighterStrength" },
              min: 10,
              max: 100,
              step: 1,
              defaultValue: 70,
              marks: { 10: "10%", 70: "70%", 100: "100%" },
            },
          ],
        },
      ],
    },
    {
      id: "lyricTranslationPronunciation",
      icon: IconLucideLanguages,
      group: "settings.sectionGroup.lyricAppearanceGroup",
      items: [
        {
          key: "swapTranslationPronunciation",
          type: "switch",
          binding: { store: "settings", path: "lyric.swapTranslationPronunciation" },
          defaultValue: true,
          disabled: () =>
            !useSettingsStore().lyric.showTranslation || !useSettingsStore().lyric.showRomanization,
          tag: { text: "Beta" },
        },
        {
          key: "largerLyricText",
          type: "select",
          binding: { store: "settings", path: "lyric.largerLyricText" },
          options: [
            { value: "lyrics", labelKey: "settings.largerLyricText.lyrics" },
            { value: "pronunciation", labelKey: "settings.largerLyricText.pronunciation" },
          ],
          defaultValue: "lyrics",
          disabled: () => !useSettingsStore().lyric.showRomanization,
          tag: { text: "Beta" },
        },
        {
          key: "forceLinePronunciationAsMain",
          type: "switch",
          binding: { store: "settings", path: "lyric.forceLinePronunciationAsMain" },
          defaultValue: false,
          disabled: () => !useSettingsStore().lyric.showRomanization,
          tag: { text: "Beta" },
        },
        {
          key: "independentWordRomanizationProgress",
          type: "switch",
          binding: {
            store: "settings",
            path: "lyric.independentWordRomanizationProgress",
          },
          defaultValue: false,
          disabled: () => !useSettingsStore().lyric.showRomanization,
          tag: { text: "Beta" },
        },

        {
          key: "fallbackTranslation",
          type: "switch",
          binding: { store: "settings", path: "lyric.fallbackTranslation" },
          defaultValue: true,
        },
        {
          key: "showRuby",
          type: "switch",
          binding: { store: "settings", path: "lyric.showRuby" },
          defaultValue: true,
        },

        {
          key: "forceSyllableSpacing",
          type: "switch",
          binding: { store: "settings", path: "lyric.forceSyllableSpacing" },
          defaultValue: false,
          disabled: () => !useSettingsStore().lyric.showRomanization,
          children: [
            {
              key: "preserveAppleSyllableSpacing",
              type: "switch",
              binding: { store: "settings", path: "lyric.preserveAppleSyllableSpacing" },
              defaultValue: true,
              visible: () => useSettingsStore().lyric.forceSyllableSpacing,
            },
          ],
        },
        {
          key: "hideChinesePronunciation",
          type: "switch",
          binding: { store: "settings", path: "lyric.hideChinesePronunciation" },
          defaultValue: false,
          tag: { text: "Beta" },
        },
      ],
    },
    {
      id: "lyricDisplay",
      icon: IconLucideEye,
      group: "settings.sectionGroup.lyricAppearanceGroup",
      items: [
        {
          key: "lyricAlignment",
          type: "select",
          binding: { store: "settings", path: "lyric.alignment" },
          options: [
            { value: "auto", labelKey: "settings.lyricAlignment.auto" },
            { value: "left", labelKey: "settings.lyricAlignment.left" },
            { value: "center", labelKey: "settings.lyricAlignment.center" },
            { value: "right", labelKey: "settings.lyricAlignment.right" },
          ],
          defaultValue: "auto",
          visible: () => lyricEngine() === "physics",
        },
        {
          key: "enableScale",
          type: "switch",
          binding: { store: "settings", path: "lyric.enableScale" },
          defaultValue: true,
        },
        {
          key: "bgAlwaysBelow",
          type: "switch",
          binding: { store: "settings", path: "lyric.bgAlwaysBelow" },
          defaultValue: false,
        },
        {
          key: "enableWordHighlight",
          type: "switch",
          binding: { store: "settings", path: "lyric.enableWordHighlight" },
          defaultValue: true,
        },
        {
          key: "floatAnimationIntensity",
          type: "select",
          binding: { store: "settings", path: "lyric.floatAnimationIntensity" },
          options: [
            { value: "low", labelKey: "settings.floatAnimationIntensity.low" },
            { value: "medium", labelKey: "settings.floatAnimationIntensity.medium" },
            { value: "high", labelKey: "settings.floatAnimationIntensity.high" },
            { value: "very-high", labelKey: "settings.floatAnimationIntensity.veryHigh" },
            { value: "extreme", labelKey: "settings.floatAnimationIntensity.extreme" },
          ],
          defaultValue: "medium",
        },
        {
          key: "enableEmphasizeEffect",
          type: "switch",
          binding: { store: "settings", path: "lyric.enableEmphasizeEffect" },
          defaultValue: false,
        },
        {
          key: "disableCjkEmphasis",
          type: "switch",
          binding: { store: "settings", path: "lyric.disableCjkEmphasis" },
          defaultValue: false,
          disabled: () => !useSettingsStore().lyric.enableEmphasizeEffect,
        },
        {
          key: "raiseAlignPositionOnOverlap",
          type: "switch",
          binding: { store: "settings", path: "lyric.raiseAlignPositionOnOverlap" },
          defaultValue: false,
          tag: { text: "Beta" },
        },
        {
          key: "maxHighlightedLines",
          type: "select",
          binding: { store: "settings", path: "lyric.maxHighlightedLines" },
          options: [
            { value: 2, labelKey: "settings.maxHighlightedLines.two" },
            { value: 3, labelKey: "settings.maxHighlightedLines.three" },
          ],
          defaultValue: 3,
        },
        {
          key: "followLyricOnProgressDrag",
          type: "switch",
          binding: { store: "settings", path: "player.followLyricOnProgressDrag" },
          defaultValue: false,
          tag: { text: "Beta" },
        },
        {
          key: "enableBlur",
          type: "switch",
          binding: { store: "settings", path: "lyric.enableBlur" },
          defaultValue: false,
        },
        {
          key: "pauseClearBlur",
          type: "switch",
          binding: { store: "settings", path: "lyric.pauseClearBlur" },
          defaultValue: false,
          disabled: () => !useSettingsStore().lyric.enableBlur,
        },
        {
          key: "hidePassedLines",
          type: "switch",
          binding: { store: "settings", path: "lyric.hidePassedLines" },
          defaultValue: false,
        },
      ],
    },
  ],
};

export default lyricCategory;
