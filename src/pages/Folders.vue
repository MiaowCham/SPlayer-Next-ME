<script setup lang="ts">
defineOptions({ name: "Folders" });

import type { Track } from "@shared/types/player";
import type { FolderNode } from "@/types/folder";
import type { DropdownMenuItem } from "@/components/ui/SDropdownMenu.vue";
import { useLibraryStore } from "@/stores/library";
import { usePlaylistStore } from "@/stores/playlist";
import { useStatusStore } from "@/stores/status";
import { toast } from "@/composables/useToast";
import { dialog } from "@/composables/useDialog";
import SongList from "@/components/list/SongList.vue";
import * as player from "@/core/player";
import IconLucideFolder from "~icons/lucide/folder";
import IconLucideFolderOpen from "~icons/lucide/folder-open";
import IconLucideMusic from "~icons/lucide/music";
import IconLucideChevronRight from "~icons/lucide/chevron-right";
import IconLucidePlay from "~icons/lucide/play";
import IconLucideListChecks from "~icons/lucide/list-checks";
import IconLucideListPlus from "~icons/lucide/list-plus";
import IconLucideEllipsis from "~icons/lucide/ellipsis";
import IconFolderX from "~icons/lucide/folder-x";
import IconTrash from "~icons/lucide/trash-2";
import IconLucideWandSparkles from "~icons/lucide/wand-sparkles";

const { t } = useI18n();
const libraryStore = useLibraryStore();
const playlistStore = usePlaylistStore();
const statusStore = useStatusStore();
const { tracks, initialized, folderTree, folderCount, scanning, scanDirs, scanProgress } =
  storeToRefs(libraryStore);

const trackCount = computed(() => tracks.value.filter((tr) => !!tr.path).length);

const expanded = ref<string[]>([]);
const selectedFolder = shallowRef<FolderNode | null>(null);
const songListRef = shallowRef<InstanceType<typeof SongList> | null>(null);
const createOpen = ref(false);
const managerOpen = ref(false);
const blockedOpen = ref(false);
const blockedDirs = ref<string[]>([]);
const updating = ref(false);
const batchMatchOpen = ref(false);
const batchMatchTracks = shallowRef<Track[]>([]);
const batchMatchTitle = ref("");

/** 按需读取屏蔽列表，避免移除扫描根后显示旧路径 */
const showBlocked = async (): Promise<void> => {
  const result = await window.api.library.getBlockedDirs();
  if (!result.success || !result.data) {
    toast.error(t("folder.failed"));
    return;
  }
  blockedDirs.value = result.data;
  blockedOpen.value = true;
};

/**
 * 同步目录屏蔽状态，恢复后增量补扫
 * @param dir - 目录路径
 * @param block - 是否屏蔽
 */
const setBlocked = async (dir: string, block: boolean): Promise<void> => {
  if (updating.value || scanning.value) return;
  updating.value = true;
  try {
    const result = block
      ? await window.api.library.blockDir(dir)
      : await window.api.library.unblockDir(dir);
    if (!result.success || !result.data) {
      toast.error(t("folder.failed"));
      return;
    }
    blockedDirs.value = result.data;
    await libraryStore.refreshDirectoryTracks();
    if (!block) await libraryStore.startScan(true);
  } finally {
    updating.value = false;
  }
};

/** 将树节点映射回扫描根原始路径，保留盘符末尾的分隔符 */
const roots = computed(
  () =>
    new Map(scanDirs.value.map((dir) => [dir.replace(/\\/g, "/").replace(/\/$/, "") || "/", dir])),
);

/**
 * 为当前目录提供操作，仅扫描根允许直接移除
 * @param node - 右键目标
 */
const folderMenu = (node: FolderNode): DropdownMenuItem[] => [
  { key: "play", label: t("common.playAll"), icon: IconLucidePlay },
  {
    key: "matchMetadata",
    label: t("folder.batchMatchMetadata"),
    icon: IconLucideWandSparkles,
    disabled: !node.tracks.some((track) => track.path && !track.cuePath),
  },
  { key: "open", label: t("folder.open"), icon: IconLucideFolderOpen },
  {
    key: "block",
    label: t("folder.block"),
    icon: IconFolderX,
    separator: true,
    disabled: scanning.value || updating.value,
  },
  {
    key: "remove",
    label: t("library.removeFolder"),
    icon: IconTrash,
    show: roots.value.has(node.path),
    disabled: scanning.value || updating.value,
  },
];

/**
 * 操作右键目标，不依赖左键选择状态
 * @param key - 菜单操作
 * @param node - 目标文件夹
 */
const handleFolder = async (key: string, node: FolderNode): Promise<void> => {
  const dir = roots.value.get(node.path) ?? node.path;
  if (key === "play") {
    player.playFrom(toRaw(node.tracks));
    return;
  }
  if (key === "matchMetadata") {
    batchMatchTracks.value = node.tracks;
    batchMatchTitle.value = node.name;
    batchMatchOpen.value = true;
    return;
  }
  if (key === "open") {
    if (!(await window.api.library.openDir(dir)).success) toast.error(t("folder.failed"));
    return;
  }
  if (key !== "block" && key !== "remove") return;
  const block = key === "block";
  const confirmed = await dialog.confirm({
    type: "warning",
    title: t(block ? "folder.block" : "library.removeFolder"),
    description: t(block ? "folder.blockHint" : "library.removeFolderConfirm"),
    content: dir,
  });
  if (!confirmed || scanning.value || updating.value) return;
  if (block) await setBlocked(dir, true);
  else if (!(await libraryStore.removeScanDir(dir))) toast.error(t("folder.failed"));
};

/** 更多操作菜单 */
const moreMenuItems = computed<DropdownMenuItem[]>(() => [
  {
    key: "createPlaylist",
    label: t("collection.create", { type: t("collection.playlist") }),
    icon: IconLucideListPlus,
  },
  {
    key: "matchMetadata",
    label: t("folder.batchMatchMetadata"),
    icon: IconLucideWandSparkles,
    disabled: !selectedTracks.value.some((track) => track.path && !track.cuePath),
  },
  { key: "batchManage", label: t("songList.batch.manage"), icon: IconLucideListChecks },
]);

/** 处理更多操作 */
const handleMore = (key: string): void => {
  if (key === "createPlaylist") createOpen.value = true;
  else if (key === "matchMetadata" && selectedFolder.value) {
    batchMatchTracks.value = selectedTracks.value;
    batchMatchTitle.value = selectedFolder.value.name;
    batchMatchOpen.value = true;
  } else if (key === "batchManage") songListRef.value?.enterBatch();
};

// 默认展开/选中只在首次拿到非空树时执行一次，之后用户的折叠/选择不再被覆盖
let defaultsApplied = false;

const findFolder = (nodes: FolderNode[], path: string): FolderNode | null => {
  for (const node of nodes) {
    if (node.path === path) return node;
    const hit = findFolder(node.children, path);
    if (hit) return hit;
  }
  return null;
};

watch(
  [folderTree, initialized],
  ([current, init]) => {
    if (current.length === 0) {
      selectedFolder.value = null;
      defaultsApplied = false;
      return;
    }
    if (!defaultsApplied && init) {
      expanded.value = current.map((root) => root.path);
      selectedFolder.value = current[0];
      defaultsApplied = true;
      return;
    }
    /** 树结构变了，按 path 重新定位选中项 */
    if (selectedFolder.value) {
      const same = findFolder(current, selectedFolder.value.path);
      if (!same) selectedFolder.value = current[0];
      else if (same !== selectedFolder.value) selectedFolder.value = same;
    } else if (init) {
      selectedFolder.value = current[0];
    }
  },
  { immediate: true },
);

const selectedTracks = computed<Track[]>(() => {
  const folder = selectedFolder.value;
  return folder ? toRaw(folder.tracks) : [];
});

const handlePlayAll = (): void => {
  if (selectedTracks.value.length === 0) return;
  player.playFrom(selectedTracks.value);
};

/** 文件夹创建为本地歌单 */
const handleCreated = async (playlistId: string): Promise<void> => {
  const count = await playlistStore.addTracks(playlistId, selectedTracks.value);
  toast.success(t("collection.tracksAdded", { count }));
};

const getKey = (node: FolderNode): string => node.path;
const getChildren = (node: FolderNode): FolderNode[] | undefined =>
  node.children.length > 0 ? node.children : undefined;

onActivated(libraryStore.loadAndScan);
</script>

<template>
  <div class="flex flex-col h-full">
    <div class="shrink-0 px-5 pb-2">
      <div class="flex flex-wrap items-center gap-3 mt-2 mb-4">
        <h1 class="text-3xl font-bold text-on-surface text-balance">{{ t("folder.label") }}</h1>
        <div
          v-if="trackCount > 0"
          class="flex items-center gap-3 text-sm text-on-surface-variant/50"
        >
          <span class="flex items-center gap-1">
            <IconLucideFolder class="size-3.5" />
            {{ t("folder.totalFolders", { count: folderCount }) }}
          </span>
          <span class="flex items-center gap-1">
            <IconLucideMusic class="size-3.5" />
            {{ t("common.totalSongs", { count: trackCount }) }}
          </span>
        </div>
        <span v-if="scanning && scanProgress" class="text-xs text-on-surface-variant">
          {{
            t("library.scanProgress", { scanned: scanProgress.scanned, total: scanProgress.total })
          }}
        </span>
        <SButton class="ml-auto" size="small" variant="secondary" @click="managerOpen = true">
          <template #icon><IconLucideFolderOpen /></template>
          {{ t("library.folders") }}
        </SButton>
        <SButton size="small" variant="secondary" @click="showBlocked">
          <template #icon><IconFolderX /></template>
          {{ t("folder.blocked") }}
        </SButton>
        <SButton
          class="self-center"
          variant="secondary"
          circle
          size="small"
          :title="t('folder.refresh')"
          :aria-label="t('folder.refresh')"
          :disabled="scanning || updating || scanDirs.length === 0"
          @click="libraryStore.startScan(true)"
        >
          <template #icon>
            <IconLucideRefreshCw :class="{ 'animate-spin': scanning }" />
          </template>
        </SButton>
      </div>
    </div>
    <div v-if="folderTree.length > 0" class="flex-1 min-h-0 pl-3 pb-3">
      <SSplitter
        v-model="statusStore.folderTreeWidth"
        :default-size="256"
        :min-size="192"
        :max-size="420"
        :end-min-percent="45"
        :handle-label="t('folder.resizeTree')"
      >
        <template #start>
          <div
            class="h-full bg-surface-panel border border-solid border-primary/12 rounded-xl overflow-hidden"
          >
            <STree
              v-model="selectedFolder"
              v-model:expanded="expanded"
              :items="folderTree"
              :get-key="getKey"
              :get-children="getChildren"
              :indent="16"
            >
              <template #node="{ node, isExpanded, hasChildren }">
                <SContextMenu :items="folderMenu(node)" @select="handleFolder($event, node)">
                  <div class="flex items-center gap-2 min-w-0 flex-1 h-full" :title="node.path">
                    <IconLucideChevronRight
                      v-if="hasChildren"
                      class="size-4 shrink-0 text-on-surface-variant/70 transition-transform duration-200"
                      :class="isExpanded ? 'rotate-90' : ''"
                    />
                    <span v-else class="size-4 shrink-0" />
                    <component
                      :is="isExpanded && hasChildren ? IconLucideFolderOpen : IconLucideFolder"
                      class="size-4 shrink-0"
                    />
                    <span class="flex-1 min-w-0 truncate text-sm">{{ node.name }}</span>
                    <span class="shrink-0 text-xs text-on-surface-variant/50 tabular-nums">
                      {{ node.tracks.length }}
                    </span>
                  </div>
                </SContextMenu>
              </template>
            </STree>
          </div>
        </template>
        <template #end>
          <SongList
            v-if="selectedFolder && selectedTracks.length > 0"
            ref="songListRef"
            :items="selectedTracks"
            show-album
            show-duration
            sort-key="folders"
            enable-sort
          >
            <template #topInfo>
              <div
                class="folder-top-info mx-3 mb-2 flex items-center gap-2 pl-3 pr-6 py-3 bg-surface-panel border-2 border-solid border-primary/12 rounded-xl"
                style="container-type: inline-size"
              >
                <SButton
                  type="primary"
                  variant="secondary"
                  size="small"
                  round
                  :title="t('common.playAll')"
                  :aria-label="t('common.playAll')"
                  :disabled="selectedTracks.length === 0"
                  @click="handlePlayAll"
                >
                  <template #icon><IconLucidePlay /></template>
                  <span class="folder-btn-label">{{ t("common.playAll") }}</span>
                </SButton>
                <SButton
                  variant="secondary"
                  size="small"
                  round
                  :title="t('songList.batch.manage')"
                  :aria-label="t('songList.batch.manage')"
                  :disabled="selectedTracks.length === 0"
                  @click="songListRef?.enterBatch()"
                >
                  <template #icon><IconLucideListChecks /></template>
                  <span class="folder-btn-label">{{ t("songList.batch.manage") }}</span>
                </SButton>
                <SDropdownMenu :items="moreMenuItems" align="start" @select="handleMore">
                  <template #trigger>
                    <SButton
                      variant="secondary"
                      circle
                      size="small"
                      :disabled="selectedTracks.length === 0"
                    >
                      <template #icon><IconLucideEllipsis /></template>
                    </SButton>
                  </template>
                </SDropdownMenu>
                <SDivider vertical class="h-6 mx-1" />
                <IconLucideFolderOpen class="size-4 text-primary shrink-0" />
                <div class="flex-1 min-w-0">
                  <div class="text-sm font-medium truncate">{{ selectedFolder.name }}</div>
                  <div class="text-xs text-on-surface-variant/60 truncate">
                    {{ selectedFolder.path }}
                  </div>
                </div>
                <span class="shrink-0 flex items-center gap-1 text-xs text-on-surface-variant/60">
                  <IconLucideMusic class="size-3.5" />
                  {{ t("common.totalSongs", { count: selectedTracks.length }) }}
                </span>
              </div>
            </template>
          </SongList>
          <div v-else class="h-full flex items-center justify-center">
            <div class="text-center text-on-surface-variant/50">
              <IconLucideMusic class="size-10 mx-auto mb-2 opacity-30" />
              <div class="text-sm">{{ t("common.noData") }}</div>
            </div>
          </div>
        </template>
      </SSplitter>
    </div>
    <!-- 空状态 -->
    <div v-else class="flex-1 flex items-center justify-center">
      <div class="text-center text-on-surface-variant/50">
        <IconLucideFolder class="size-12 mx-auto mb-3 opacity-30" />
        <div class="text-sm mb-1">{{ t("library.noLocalData") }}</div>
        <div class="text-xs mb-4 opacity-70">{{ t("folder.emptyHint") }}</div>
        <SButton type="primary" variant="secondary" @click="managerOpen = true">
          <template #icon><IconLucideFolderOpen /></template>
          {{ t("library.folders") }}
        </SButton>
      </div>
    </div>
    <SDialog
      v-model:open="managerOpen"
      :title="t('library.folders')"
      :description="t('library.foldersDescription')"
      width="520px"
    >
      <FolderManager @added="libraryStore.startScan(false)" />
      <template #footer>
        <SButton :disabled="scanning || !scanDirs.length" @click="libraryStore.startScan(false)">
          {{ t(scanning ? "library.scanning" : "library.scanAll") }}
        </SButton>
      </template>
    </SDialog>
    <SDialog
      v-model:open="blockedOpen"
      :title="t('folder.blocked')"
      :description="t('folder.blockHint')"
      width="520px"
    >
      <div v-if="!blockedDirs.length" class="text-sm text-on-surface-variant">
        {{ t("folder.noneBlocked") }}
      </div>
      <div
        v-for="dir in blockedDirs"
        :key="dir"
        class="flex items-center gap-3 mb-2 rounded-lg bg-on-surface/4 px-3 py-2"
      >
        <IconFolderX class="size-4 shrink-0" />
        <span class="flex-1 min-w-0 text-sm break-all">{{ dir }}</span>
        <SButton
          size="small"
          variant="secondary"
          :disabled="updating || scanning"
          @click="setBlocked(dir, false)"
        >
          {{ t("folder.restore") }}
        </SButton>
      </div>
    </SDialog>
    <PlaylistCreateDialog
      v-model:open="createOpen"
      mode="local"
      :initial-name="selectedFolder?.name"
      @created="handleCreated"
    />
    <BatchTagMatchDialog
      v-model:open="batchMatchOpen"
      :tracks="batchMatchTracks"
      :title="batchMatchTitle"
    />
  </div>
</template>

<style scoped>
@container (max-width: 560px) {
  .folder-top-info .folder-btn-label {
    display: none;
  }
}
</style>
