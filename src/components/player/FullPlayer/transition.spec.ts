import { mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { inject, nextTick, reactive, ref } from "vue";
import { fullPlayerContextKey } from "./context";
import FullPlayer from "./index.vue";

const expanded = ref(false);
vi.mock("@/stores/status", () => ({
  useStatusStore: () => reactive({ isPlayerExpanded: expanded, isPlaying: ref(false) }),
}));
vi.mock("@/stores/settings", () => ({
  useSettingsStore: () => ({ player: { layout: "apple" } }),
}));
vi.mock("@/services/playerTransition", async () => ({
  playerTransitionActive: (await import("vue")).ref(true),
}));
vi.mock("@/composables/useImmersiveMode", () => ({ useImmersiveMode: () => ({}) }));
vi.mock("./layouts/standard/ClassicLayout.vue", () => ({ default: {} }));
vi.mock("./layouts/standard/FullCoverLayout.vue", () => ({ default: {} }));
vi.mock("./layouts/standard/FullLyricLayout.vue", () => ({ default: {} }));
vi.mock("./layouts/spam/SpamLayout.vue", () => ({ default: {} }));
vi.mock("./layouts/apple/AppleLayout.vue", () => ({
  default: {
    setup: () => {
      const context = inject(fullPlayerContextKey)!;
      watch(
        context.lyricMounted,
        (mounted) => {
          if (mounted) context.onLyricReady();
        },
        { immediate: true },
      );
      return () => (context.lyricMounted.value && context.contentActive.value ? "lyrics" : "");
    },
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

it("共享过渡滑入时立即准备歌词，收起取消未执行的初始化", async () => {
  const idle = vi.fn(() => 12);
  const cancel = vi.fn();
  vi.stubGlobal("requestIdleCallback", idle);
  vi.stubGlobal("cancelIdleCallback", cancel);
  const wrapper = mount(FullPlayer, {
    global: {
      stubs: {
        teleport: true,
        transition: false,
        BottomSpectrum: true,
        PlayerBackground: { props: ["active"], template: "<div v-if='active'>background</div>" },
      },
    },
  });
  try {
    expanded.value = true;
    await nextTick();
    await nextTick();
    expect(wrapper.text()).toContain("background");
    expect(wrapper.text()).toContain("lyrics");
    expect(idle).toHaveBeenCalledTimes(1);
    expanded.value = false;
    await nextTick();
    expect(cancel).toHaveBeenCalledWith(12);
    expanded.value = true;
    await nextTick();
    await vi.waitFor(() => expect(idle).toHaveBeenCalledTimes(2));
    const callback = vi.mocked(requestIdleCallback).mock.calls.at(-1)![0];
    callback({ didTimeout: true, timeRemaining: () => 0 });
    await nextTick();
    expect(wrapper.text()).toContain("background");
  } finally {
    wrapper.unmount();
    expanded.value = false;
  }
});
