<script setup lang="ts">
import { getContributors, readContributors, type Contributor } from "@/apis/github";
import { useCopyText } from "@/composables/useCopyText";
import { updateSection } from "@/settings/sections/update";
import { useUpdateStore } from "@/stores/update";
import { openExternal } from "@/utils/url";
import { APP_VERSION, REPO_URL, IS_APPX, COMMIT_HASH, COMMIT_DATE } from "@/utils/config";
import IconLucideGithub from "~icons/lucide/github";
import IconLucideRss from "~icons/lucide/rss";
import IconLucideArrowUpRight from "~icons/lucide/arrow-up-right";
import IconLucideChevronDown from "~icons/lucide/chevron-down";

const props = defineProps<{ highlightKey?: string }>();

/**
 * 与通用设置区块保持相同的入场节奏，搜索定位时取消延迟
 * @param index - 标题或内容组在页面中的动画顺序
 * @returns 入场动画的延迟和填充方式
 */
const itemStyle = (index: number) => ({
  animationDelay: props.highlightKey ? "0s" : `${index * 0.03}s`,
  animationFillMode: "backwards" as const,
});

const { t } = useI18n();
const { copy } = useCopyText();
const update = useUpdateStore();

/** 提交时间 */
const commitTimeAgo = useTimeAgo(new Date(COMMIT_DATE));
/** 当前版本 */
const versions = window.electron.process.versions;
/** 操作系统信息 */
const osInfo = window.api.system.osInfo;

/** 检查更新中 */
const checking = computed(() => update.phase === "checking");

/** 打开日志目录 */
const handleOpenLogs = (): void => void window.api.system.openLogsDir();

interface EnvItem {
  label: string;
  value?: string;
  url?: string;
}

/** 环境信息列表 */
const envItems = computed<EnvItem[]>(() => [
  {
    label: t("settings.about.commit"),
    value: COMMIT_HASH,
    url: `https://github.com/MiaowCham/SPlayer-Next-ME/commit/${COMMIT_HASH}`,
  },
  {
    label: t("settings.about.date"),
    value: `${COMMIT_DATE} (${commitTimeAgo.value})`,
  },
  { label: "Electron", value: versions.electron },
  { label: "Chromium", value: versions.chrome },
  { label: "Node.js", value: versions.node },
  { label: "V8", value: versions.v8 },
  { label: "OS", value: `${osInfo.type} ${osInfo.arch} ${osInfo.release}` },
]);

/** 复制环境信息 */
const handleCopyEnvInfo = (): void => {
  const info = envItems.value.map((item) => `${item.label}: ${item.value}`).join("\n");
  copy(info);
};

interface Dependency {
  name: string;
  descriptionKey: string;
  url: string;
}

/** 依赖的开源项目 */
const dependencies: Dependency[] = [
  {
    name: "imsyy",
    descriptionKey: "settings.about.originalAuthor",
    url: "https://github.com/imsyy",
  },
  {
    name: "applemusic-like-lyrics",
    descriptionKey: "settings.about.dependencies.lyrics",
    url: "https://github.com/Steve-xmh/applemusic-like-lyrics",
  },
  {
    name: "NeteaseCloudMusicApiEnhanced",
    descriptionKey: "settings.about.dependencies.neteaseApi",
    url: "https://github.com/neteasecloudmusicapienhanced/api-enhanced",
  },
  {
    name: "Lyricify-Backgrounds",
    descriptionKey: "settings.about.dependencies.lyricifyBackgrounds",
    url: "https://github.com/WXRIW/Lyricify-Backgrounds",
  },
  {
    name: "am-ttml-fetch",
    descriptionKey: "settings.about.dependencies.amTtmlFetch",
    url: "https://github.com/kid141252010/am-ttml-fetch",
  },
  {
    name: "pinyin-pro",
    url: "https://github.com/zh-lx/pinyin-pro",
    descriptionKey: "settings.about.pinyin",
  },
  {
    name: "to-jyutping",
    url: "https://github.com/CanCLID/to-jyutping",
    descriptionKey: "settings.about.jyutping",
  },
  {
    name: "Alimama FangYuanTi VF",
    url: "https://fontx.cn/fonts/871/alimama-fangyuanti-vf",
    descriptionKey: "settings.about.alimamaFont",
  },
  {
    name: "ko-romanization",
    url: "https://github.com/MiaowCham/SPlayer-Next-ME/blob/main/resources/lyric-dictionaries/ko-romanization-v1.json",
    descriptionKey: "settings.about.koreanDict",
  },
  {
    name: "ru-latin",
    url: "https://github.com/MiaowCham/SPlayer-Next-ME/blob/main/resources/lyric-dictionaries/ru-latin-v1.json",
    descriptionKey: "settings.about.russianDict",
  },
  {
    name: "kuromoji.js",
    url: "https://github.com/takuyaa/kuromoji.js",
    descriptionKey: "settings.about.kuromoji",
  },
  {
    name: "WanaKana",
    url: "https://github.com/WaniKani/WanaKana",
    descriptionKey: "settings.about.wana",
  },
  {
    name: "Codex",
    descriptionKey: "settings.about.dependencies.codex",
    url: "https://openai.com/codex/",
  },
];

const showAllDependencies = ref(false);
/** 特别致谢折叠时仅展示第一栏（3 项） */
const visibleDependencies = computed(() =>
  showAllDependencies.value ? dependencies : dependencies.slice(0, 3),
);
const hasMoreDependencies = computed(() => dependencies.length > 3);

/** 社区与资讯入口 */
const community = computed(() => [
  {
    name: "SPlayer-Next-ME",
    url: REPO_URL,
    icon: IconLucideGithub,
  },
  {
    name: t("settings.about.upstreamRepo"),
    url: "https://github.com/SPlayer-Dev/SPlayer-Next",
    icon: IconLucideGithub,
  },
  {
    name: t("settings.about.officialSite"),
    url: "https://splayer-next-me.miaowcham.com",
    icon: IconLucideRss,
  },
]);

// 随包提供贡献者快照，首屏不依赖 GitHub API 和头像服务
const developers = shallowRef<Contributor[]>(
  [
    "imsyy.jpg",
    "MoYingJi.jpg",
    "kyv001.jpg",
    "PhantomPixel-0418.png",
    "OMSociety.jpg",
    "laoshuikaixue.png",
    "apoint123.png",
    "kid141252010.png",
    "xingranya.png",
    "scsfu.jpg",
    "Jeasin.jpg",
    "foragedysetour.jpg",
    "Holden-Cross.jpg",
    "RhoPaper.jpg",
    "ITManCHINA.jpg",
    "Yueby.png",
    "okamitimo233.jpg",
    "nope-e.jpg",
    "nlsdt.jpg",
    "elaina-agi.png",
    "wxs7655.png",
    "smzase.png",
    "GLZ-gaoxiaoling.jpg",
    "lyimoexiao.jpg",
    "d4yt1m3.jpg",
    "WorldSansha.png",
    "Silcat2011.png",
    "Pissofdvpe.png",
    "Suoerix.jpg",
    "K-Blaaaack.png",
    "Isilsolme.png",
    "ExusiaiSkraCovenant.jpg",
    "EveSunMaple.jpg",
    "qwunros.png",
    "29ktsNelson.png",
  ].map((file) => {
    const login = file.split(".")[0];
    return {
      login,
      htmlUrl: `https://github.com/${login}`,
      avatar: `./images/developers/${file}`,
    };
  }),
);
const showAllDevelopers = ref(false);

/** 默认仅展示前 6 位，其余折叠 */
const visibleDevelopers = computed(() => {
  return showAllDevelopers.value ? developers.value : developers.value.slice(0, 6);
});
const hasMoreDevelopers = computed(() => developers.value.length > 6);

const pinnedFork = ["MiaowCham", "zhr166"].map((login) => ({
  login,
  htmlUrl: "https://github.com/" + login,
  avatar: "./images/developers/" + login + (login === "zhr166" ? ".jpg" : ".png"),
}));
const forkContributors = shallowRef<Contributor[]>(pinnedFork);
const localDevelopers = developers.value;
const upstreamRepo = "SPlayer-Dev/SPlayer-Next";
const forkRepo = "MiaowCham/SPlayer-Next-ME";

/** 按账号合并两个仓库的快照，保留本地署名和内置头像 */
function mergeContributors(upstream: Contributor[], fork: Contributor[]) {
  const known = new Map(localDevelopers.map((dev) => [dev.login.toLowerCase(), dev]));
  const contributors = new Map(pinnedFork.map((dev) => [dev.login.toLowerCase(), dev]));
  for (const dev of upstream) {
    const key = dev.login.toLowerCase();
    if (!contributors.has(key) && !known.has(key)) known.set(key, dev);
  }
  for (const dev of fork) {
    const key = dev.login.toLowerCase();
    const local = contributors.get(key);
    if (local) contributors.set(key, { ...dev, avatar: local.avatar });
    else if (!known.has(key)) contributors.set(key, dev);
  }
  developers.value = [...known.values()];
  forkContributors.value = [...contributors.values()];
}

/** 首屏使用缓存，过期后各仓库独立刷新，离线保留最后一次成功结果 */
async function syncContributors() {
  const upstream = readContributors(upstreamRepo);
  const fork = readContributors(forkRepo);
  mergeContributors(upstream.list, fork.list);
  await Promise.all(
    ([upstreamRepo, forkRepo] as const).map(async (repo) => {
      const snapshot = repo === upstreamRepo ? upstream : fork;
      if (Date.now() - snapshot.time < 24 * 60 * 60 * 1000) return;
      try {
        snapshot.list = await getContributors(repo);
        snapshot.time = Date.now();
        mergeContributors(upstream.list, fork.list);
        localStorage.setItem("contributors:" + repo, JSON.stringify(snapshot));
      } catch {
        /* 请求或存储不可用时保留现有名单 */
      }
    }),
  );
}
onMounted(syncContributors);
</script>

<template>
  <div class="flex flex-col gap-8">
    <!-- 关于软件 -->
    <section>
      <h3
        class="animate-slide-in-item flex items-center gap-2 text-lg font-semibold text-on-surface mb-3 px-1"
        :style="itemStyle(0)"
      >
        <span class="w-0.75 h-4 rounded-full bg-primary" />
        {{ t("settings.section.aboutApp") }}
      </h3>
      <SCard
        variant="settings"
        :bordered="false"
        radius="xl"
        class="animate-slide-in-item flex flex-wrap items-center gap-4"
        :style="itemStyle(1)"
      >
        <SLogo :size="34" />
        <div class="flex items-center gap-2 mr-auto">
          <span class="text-lg font-logo text-on-surface">SPlayer-Next</span>
          <span
            class="text-lg text-primary"
            style="font-family: &quot;AlimamaFangYuanTi&quot;, sans-serif; font-weight: 700"
          >
            ME
          </span>
          <STag type="primary" size="small" round>v{{ APP_VERSION }}</STag>
          <STag v-if="IS_APPX" type="primary" size="small" round>
            {{ t("settings.storeVersion") }}
          </STag>
        </div>
        <div class="flex items-center gap-2">
          <SButton
            variant="secondary"
            :loading="checking"
            :disabled="['checking', 'cancelling', 'installing'].includes(update.phase)"
            @click="update.checkManually()"
          >
            <template #icon><IconLucideRefreshCw /></template>
            {{
              IS_APPX
                ? t("update.goStore")
                : update.hasUpdate
                  ? t("settings.about.newVersion")
                  : checking
                    ? t("settings.about.checking")
                    : t("settings.about.checkUpdate")
            }}
          </SButton>
          <SButton variant="secondary" @click="handleOpenLogs">
            {{ t("settings.about.openLogs") }}
          </SButton>
        </div>
      </SCard>
    </section>
    <SettingsSection
      class="!mb-0"
      :section="updateSection"
      :highlight-key="highlightKey"
      :start-index="2"
    />
    <!-- 特别致谢 -->
    <section>
      <h3
        class="animate-slide-in-item flex items-center gap-2 text-lg font-semibold text-on-surface mb-3 px-1"
        :style="itemStyle(5)"
      >
        <span class="w-0.75 h-4 rounded-full bg-primary" />
        {{ t("settings.section.specialThanks") }}
      </h3>
      <div class="animate-slide-in-item grid grid-cols-3 gap-2.5" :style="itemStyle(6)">
        <SCard
          v-for="dep in visibleDependencies"
          :key="dep.name"
          variant="settings"
          hoverable
          :bordered="false"
          class="group text-left"
          @click="openExternal(dep.url)"
        >
          <div class="flex items-center gap-1.5">
            <span class="text-sm font-medium text-on-surface truncate">{{ dep.name }}</span>
            <IconLucideArrowUpRight
              class="size-3.5 text-on-surface-variant/40 group-hover:text-primary transition-colors"
            />
          </div>
          <div class="text-xs text-on-surface-variant/70 mt-0.5 line-clamp-1">
            {{ t(dep.descriptionKey) }}
          </div>
        </SCard>
      </div>
      <SButton
        v-if="hasMoreDependencies"
        variant="text"
        size="small"
        class="animate-slide-in-item mt-3"
        :style="itemStyle(6)"
        @click="showAllDependencies = !showAllDependencies"
      >
        {{
          showAllDependencies ? t("settings.about.collapse") : t("settings.about.showMoreThanks")
        }}
        <template #icon>
          <IconLucideChevronDown
            class="transition-transform"
            :class="showAllDependencies && 'rotate-180'"
          />
        </template>
      </SButton>
    </section>

    <!-- 开发人员 -->
    <section>
      <h3
        class="animate-slide-in-item flex items-center gap-2 text-lg font-semibold text-on-surface mb-3 px-1"
        :style="itemStyle(7)"
      >
        <span class="w-0.75 h-4 rounded-full bg-primary" />
        {{ t("settings.section.forkContributors") }}
      </h3>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <SCard
          v-for="dev in forkContributors"
          :key="dev.login"
          variant="settings"
          hoverable
          :bordered="false"
          size="small"
          class="flex items-center gap-2.5"
          @click="openExternal(dev.htmlUrl)"
        >
          <SImg
            :src="dev.avatar"
            fallback="./images/avatar.jpg"
            class="size-9 rounded-full shrink-0"
          />
          <div class="min-w-0">
            <div class="text-sm font-medium text-on-surface truncate">{{ dev.login }}</div>
            <div class="text-xs text-on-surface-variant/60 truncate">
              {{ dev.login.toLowerCase() === "miaowcham" ? "Fork Author" : "Contributor" }}
            </div>
          </div>
        </SCard>
      </div>
    </section>
    <section>
      <h3 class="flex items-center gap-2 text-lg font-semibold text-on-surface mb-3 px-1">
        <span class="w-0.75 h-4 rounded-full bg-primary" />
        {{ t("settings.section.developers") }}
      </h3>
      <div
        class="animate-slide-in-item grid grid-cols-2 sm:grid-cols-3 gap-2.5"
        :style="itemStyle(8)"
      >
        <SCard
          v-for="dev in visibleDevelopers"
          :key="dev.login"
          variant="settings"
          hoverable
          :bordered="false"
          size="small"
          class="flex items-center gap-2.5"
          @click="openExternal(dev.htmlUrl)"
        >
          <SImg
            :src="dev.avatar"
            fallback="./images/avatar.jpg"
            class="size-9 rounded-full shrink-0"
          />
          <div class="min-w-0">
            <div class="text-sm font-medium text-on-surface truncate">{{ dev.login }}</div>
            <div class="text-xs text-on-surface-variant/60 truncate">
              {{ dev.login === "imsyy" ? "Original Author" : "Contributor" }}
            </div>
          </div>
        </SCard>
      </div>
      <SButton
        v-if="hasMoreDevelopers"
        variant="text"
        size="small"
        class="animate-slide-in-item mt-3"
        :style="itemStyle(8)"
        @click="showAllDevelopers = !showAllDevelopers"
      >
        {{ showAllDevelopers ? t("settings.about.collapse") : t("settings.about.showMore") }}
        <template #icon>
          <IconLucideChevronDown
            class="transition-transform"
            :class="showAllDevelopers && 'rotate-180'"
          />
        </template>
      </SButton>
    </section>

    <!-- 社区与资讯 -->
    <section>
      <h3
        class="animate-slide-in-item flex items-center gap-2 text-lg font-semibold text-on-surface mb-3 px-1"
        :style="itemStyle(9)"
      >
        <span class="w-0.75 h-4 rounded-full bg-primary" />
        {{ t("settings.section.community") }}
      </h3>
      <div class="animate-slide-in-item grid grid-cols-3 gap-2.5" :style="itemStyle(10)">
        <SCard
          v-for="item in community"
          :key="item.name"
          variant="settings"
          hoverable
          :bordered="false"
          class="flex items-center gap-2.5"
          @click="openExternal(item.url)"
        >
          <component :is="item.icon" class="size-5 text-on-surface-variant shrink-0" />
          <span class="text-sm font-medium text-on-surface truncate">{{ item.name }}</span>
        </SCard>
      </div>
    </section>

    <!-- 环境信息 -->
    <section>
      <div
        class="animate-slide-in-item flex items-center justify-between mb-3 px-1"
        :style="itemStyle(11)"
      >
        <h3 class="flex items-center gap-2 text-lg font-semibold text-on-surface">
          <span class="w-0.75 h-4 rounded-full bg-primary" />
          {{ t("settings.section.envInfo") }}
        </h3>
        <SButton variant="ghost" circle size="small" @click="handleCopyEnvInfo">
          <template #icon><IconLucideCopy /></template>
        </SButton>
      </div>
      <SCard
        variant="settings"
        :bordered="false"
        radius="xl"
        class="animate-slide-in-item break-all select-text space-y-1.5"
        :style="itemStyle(12)"
      >
        <div
          v-for="item in envItems"
          :key="item.label"
          class="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-2"
        >
          <span class="text-on-surface/60 shrink-0">{{ item.label }}:</span>
          <a
            v-if="item.url"
            class="text-on-surface hover:text-primary cursor-pointer flex items-center gap-1 w-fit transition-colors"
            @click.prevent="openExternal(item.url!)"
          >
            {{ item.value }}
            <IconLucideArrowUpRight class="size-3 shrink-0" />
          </a>
          <span v-else class="text-on-surface break-words">{{ item.value }}</span>
        </div>
      </SCard>
    </section>
  </div>
</template>
