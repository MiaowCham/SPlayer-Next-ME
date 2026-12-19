import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import zhCN from "@/i18n/locales/zh-CN.json";
import type { AiModelState } from "@shared/types/ai";
import type { LyricDictionaryListStatus } from "@shared/types/lyricEnhancement";
import LyricEnhancementConfig from "./LyricEnhancementConfig.vue";

const fixtures = vi.hoisted(() => ({
  show: vi.fn(),
  listModels: vi.fn(),
  dictionaryStatus: vi.fn(),
  downloadDictionary: vi.fn(),
  cancelDictionaryDownload: vi.fn(),
  removeDictionary: vi.fn(),
  onDictionaryStatus: vi.fn(() => () => {}),
  clearCache: vi.fn(),
}));

vi.mock("@/settings/useSettingsDialog", () => ({
  useSettingsDialog: () => ({ initialHighlight: { value: undefined }, show: fixtures.show }),
}));
let wrapper: VueWrapper | undefined;
let lyricCategory: (typeof import("@/settings/categories/lyric"))["default"];
const cleanupListeners: (() => void)[] = [];
const models: AiModelState = {
  models: [
    {
      id: "model-1",
      name: "翻译模型",
      protocol: "openai-compatible",
      baseUrl: "https://example.test/v1",
      model: "example-model",
      hasApiKey: true,
    },
  ],
  activeModelId: "model-1",
};
const initialStatus: LyricDictionaryListStatus = {
  state: "idle",
  items: [
    { id: "zh-pinyin", state: "missing", version: "1", received: 0, total: 324448 },
    { id: "yue-jyutping", state: "missing", version: "1", received: 0, total: 388824 },
    { id: "ja", state: "missing", version: "1", received: 0, total: 18300000 },
    { id: "ko", state: "missing", version: "1", received: 0, total: 2050 },
    { id: "ru", state: "missing", version: "1", received: 0, total: 946 },
  ],
};

/** 挂载歌词增强设置面板 */
const mountConfig = (): VueWrapper =>
  mount(LyricEnhancementConfig, {
    global: {
      plugins: [
        createI18n({
          legacy: false,
          locale: "zh-CN",
          messages: { "zh-CN": zhCN },
        }),
      ],
      stubs: {
        SAlert: { template: "<div><slot /></div>" },
        SCard: { template: "<div><slot /></div>" },
        SDialog: {
          props: ["open", "title"],
          template: "<div v-if='open'><slot /><slot name='footer' :close='() => {}' /></div>",
        },
        IconLucideBot: true,
        IconLucideBookOpen: true,
        IconLucideTrash2: true,
        SButton: {
          props: ["loading", "disabled"],
          emits: ["click"],
          template:
            "<button :disabled='disabled' :data-loading='String(loading)' @click='$emit(\"click\")'><slot name='icon' /><slot /></button>",
        },
        STag: { template: "<span class='tag'><slot /></span>" },
      },
    },
  });

beforeEach(() => {
  fixtures.listModels.mockResolvedValue(models);
  fixtures.dictionaryStatus.mockResolvedValue(initialStatus);
  fixtures.downloadDictionary.mockResolvedValue({
    state: "idle",
    items: initialStatus.items.map((item) =>
      item.id === "zh-pinyin" ? { ...item, state: "ready", received: item.total } : item,
    ),
  });
  fixtures.cancelDictionaryDownload.mockResolvedValue(initialStatus);
  fixtures.removeDictionary.mockResolvedValue(initialStatus);
  fixtures.clearCache.mockResolvedValue(undefined);
  Object.assign(window, {
    api: {
      system: { platform: "win32" },
      aiModel: { list: fixtures.listModels },
      lyricEnhancement: {
        dictionaryStatus: fixtures.dictionaryStatus,
        downloadDictionary: fixtures.downloadDictionary,
        cancelDictionaryDownload: fixtures.cancelDictionaryDownload,
        removeDictionary: fixtures.removeDictionary,
        onDictionaryStatus: fixtures.onDictionaryStatus,
        clearCache: fixtures.clearCache,
      },
    },
  });
});

beforeAll(async () => {
  vi.stubGlobal("__COMMIT_HASH__", "test");
  vi.stubGlobal("__COMMIT_DATE__", "test");
  Object.assign(window, { api: { system: { platform: "win32" } } });
  lyricCategory = (await import("@/settings/categories/lyric")).default;
});

afterAll(() => vi.unstubAllGlobals());

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  cleanupListeners.splice(0).forEach((cleanup) => cleanup());
});

describe("歌词增强设置 UI", () => {
  it("读取当前模型和词典列表状态，仅在歌词补全分区挂载管理入口", async () => {
    wrapper = mountConfig();
    await flushPromises();
    expect(wrapper.text()).toContain("翻译模型 · example-model");
    expect(wrapper.text()).toContain("已安装 0 / 5");
    expect(wrapper.text()).toContain(zhCN.settings.lyricEnhancement.manageDictionaries);

    expect(
      lyricCategory.sections
        ?.find((item) => item.id === "lyricCompletion")
        ?.items.some((item) => item.key === "completionModels"),
    ).toBe(true);
    const section = lyricCategory.sections?.find(
      (item) => item.id === "lyricTranslationPronunciation",
    );
    for (const key of ["llmTranslation", "pronunciationOptimization", "lyricEnhancementConfig"]) {
      expect(section?.items.some((item) => item.key === key)).toBe(false);
    }
  });

  it("打开词典弹窗下载失败显示错误，成功后更新状态并通知当前歌词", async () => {
    wrapper = mountConfig();
    await flushPromises();
    const changed = vi.fn();
    window.addEventListener("lyric-enhancement:changed", changed);
    cleanupListeners.push(() => window.removeEventListener("lyric-enhancement:changed", changed));

    // 点击“管理词典”打开列表弹窗
    await wrapper.findAll("button")[1].trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain(zhCN.settings.lyricEnhancement.dictionaries["ru"].label);

    const downloadButtons = () =>
      wrapper!.findAll("button").filter((btn) => btn.text().includes("下载"));

    fixtures.downloadDictionary.mockRejectedValueOnce(new Error("download failed"));
    await downloadButtons()[0].trigger("click");
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain("download failed");
    expect(changed).not.toHaveBeenCalled();

    fixtures.downloadDictionary.mockResolvedValueOnce({
      state: "idle",
      items: initialStatus.items.map((item) =>
        item.id === "zh-pinyin" ? { ...item, state: "ready", received: item.total } : item,
      ),
    });
    await downloadButtons()[0].trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain("已安装 1 / 5");
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("定位到 AI 模型设置页", async () => {
    wrapper = mountConfig();
    await flushPromises();
    await wrapper.findAll("button")[0].trigger("click");
    expect(fixtures.show).toHaveBeenCalledWith("servicesMore", "aiModelConfig");
  });
});
