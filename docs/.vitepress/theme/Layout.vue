<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, watch } from "vue";
import { useData } from "vitepress";
import DefaultTheme from "vitepress/theme";
import { createMermaidRenderer, type MermaidRenderer } from "./mermaid";

const { Layout } = DefaultTheme;
const { page } = useData();

let mermaid: MermaidRenderer | undefined;
let frame = 0;

/** 等待内容渲染到 DOM 后刷新图表 */
const scheduleMermaid = (): void => {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    frame = 0;
    mermaid?.refresh();
  });
};

onMounted(() => {
  mermaid = createMermaidRenderer();
  scheduleMermaid();
});

watch(
  () => page.value.relativePath,
  async () => {
    await nextTick();
    scheduleMermaid();
  },
);

onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  mermaid?.dispose();
});
</script>

<template>
  <Layout />
</template>
