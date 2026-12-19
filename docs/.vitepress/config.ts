import { defineConfig, type DefaultTheme, type UserConfig } from "vitepress";
import llmstxt from "vitepress-plugin-llms";
import { rootDocsPlugin, syncRootDocs } from "./plugins/rootDocs";

// 文档站启动或构建前先把根目录项目文档同步到站点，使修改能直接在页面中查看
syncRootDocs();

const base = (process.env.DOCS_BASE_PATH ?? "").replace(/\/$/, "") + "/";

const socialLinks: DefaultTheme.SocialLink[] = [
  { icon: "github", link: "https://github.com/MiaowCham/SPlayer-Next-ME" },
];

const zhTheme: DefaultTheme.Config = {
  nav: [
    { text: "首页", link: "/" },
    { text: "下载", link: "/download" },
    { text: "使用指南", link: "/guide" },
    { text: "插件", link: "/plugins/" },
    {
      text: "开发",
      items: [
        { text: "分支开发", link: "/engineering/" },
        { text: "原生模块", link: "/native" },
        { text: "外部 API", link: "/api" },
        { text: "MCP 接口", link: "/mcp" },
        { text: "贡献指南", link: "/contributing" },
      ],
    },
    { text: "类型参考", link: "/types" },
    {
      text: "关于",
      items: [
        { text: "用户协议", link: "/agreement" },
        { text: "隐私策略", link: "/privacy" },
        { text: "分支注释", link: "/fork-notes" },
      ],
    },
    {
      text: "GitHub",
      items: [
        {
          text: "分支仓库（MiaowCham/SPlayer-Next-ME）",
          link: "https://github.com/MiaowCham/SPlayer-Next-ME",
        },
        {
          text: "上游仓库（SPlayer-Dev/SPlayer-Next）",
          link: "https://github.com/SPlayer-Dev/SPlayer-Next",
        },
      ],
    },
  ],
  sidebar: [
    {
      text: "指南",
      items: [
        { text: "下载", link: "/download" },
        { text: "使用指南", link: "/guide" },
        { text: "流媒体服务", link: "/streaming" },
        { text: "用户协议", link: "/agreement" },
        { text: "隐私策略", link: "/privacy" },
        { text: "分支注释", link: "/fork-notes" },
      ],
    },
    {
      text: "分支开发",
      items: [
        { text: "概述与 AI 协作", link: "/engineering/" },
        {
          text: "项目记忆",
          collapsed: false,
          items: [
            { text: "架构设计", link: "/engineering/architecture" },
            { text: "设计决策", link: "/engineering/decisions" },
            { text: "项目规范（AGENTS）", link: "/engineering/agents" },
            { text: "第三方声明", link: "/engineering/third-party-notices" },
          ],
        },
        {
          text: "专题维护",
          collapsed: false,
          items: [
            { text: "歌词 Hook 与上游同步", link: "/engineering/amll-hooks" },
            { text: "默认歌词渲染器 Hook", link: "/engineering/lyric-dom-hooks" },
            { text: "歌词版本管理与试听", link: "/engineering/lyric-manager" },
            { text: "中文发音隐藏", link: "/engineering/pronunciation-filter" },
            { text: "AM 风格动态背景", link: "/engineering/apple-music-background" },
          ],
        },
      ],
    },
    {
      text: "插件",
      items: [
        { text: "总览与架构", link: "/plugins/" },
        { text: "插件使用", link: "/plugins-usage" },
        {
          text: "插件开发",
          link: "/plugins/development",
          collapsed: false,
          items: [
            { text: "插件 API 级别", link: "/plugins/changelog" },
            { text: "通用 API", link: "/plugins/api" },
            { text: "音源解析", link: "/plugins/source" },
            { text: "播放控制", link: "/plugins/control" },
            { text: "插件更新", link: "/plugins/update" },
          ],
        },
        { text: "LX 兼容", link: "/plugins/lx" },
      ],
    },
    {
      text: "接口",
      items: [
        { text: "外部 API（HTTP）", link: "/api" },
        { text: "WebSocket API", link: "/socket" },
        { text: "MCP 接口", link: "/mcp" },
      ],
    },
    {
      text: "播放过渡",
      items: [
        { text: "交叉过渡", link: "/crossfade" },
        { text: "AutoMix", link: "/automix" },
      ],
    },
    {
      text: "开发",
      items: [
        { text: "原生模块", link: "/native" },
        { text: "类型参考", link: "/types" },
        { text: "贡献指南", link: "/contributing" },
      ],
    },
    {
      text: "故障排查",
      items: [
        { text: "调试模式与错误排查", link: "/troubleshooting/debug" },
        { text: "macOS 常见问题", link: "/troubleshooting/macos" },
        { text: "Mac 应用显示已损坏", link: "/troubleshooting/macos-damaged" },
        { text: "Windows 7 兼容性问题", link: "/troubleshooting/windows7" },
        { text: "Ubuntu 沙箱启动失败", link: "/troubleshooting/ubuntu-sandbox" },
        { text: "Linux Wayland 兼容性", link: "/troubleshooting/wayland" },
      ],
    },
  ],
  outline: { level: [2, 3], label: "文章目录" },
  footer: {
    message: `基于 AGPL-3.0 许可发布 | <a href="${base}agreement">用户协议</a> | <a href="${base}privacy">隐私策略</a> | <a href="${base}fork-notes">分支注释</a>`,
    copyright: "Copyright © 2025-present imsyy",
  },
  editLink: {
    pattern:
      "https://github.com/MiaowCham/SPlayer-Next-ME/blob/feat/lyrics-manager-dev/docs/:path?plain=1",
    text: "查看或编辑此页",
  },
  lastUpdated: {
    text: "最后更新于",
    formatOptions: { dateStyle: "short", timeStyle: "medium" },
  },
};

const enTheme: DefaultTheme.Config = {
  nav: [
    { text: "Home", link: "/en/" },
    { text: "Download", link: "/en/download" },
    { text: "User Guide", link: "/en/guide" },
    { text: "Plugins", link: "/en/plugins/" },
    {
      text: "Development",
      items: [
        { text: "Fork Development", link: "/en/engineering/" },
        { text: "Native Modules", link: "/en/native" },
        { text: "External API", link: "/en/api" },
        { text: "MCP", link: "/en/mcp" },
        { text: "Contributing", link: "/en/contributing" },
      ],
    },
    { text: "Type Reference", link: "/en/types" },
    {
      text: "About",
      items: [
        { text: "User Agreement", link: "/en/agreement" },
        { text: "Privacy Policy", link: "/en/privacy" },
        { text: "Fork Notes", link: "/en/fork-notes" },
      ],
    },
    {
      text: "GitHub",
      items: [
        {
          text: "Fork (MiaowCham/SPlayer-Next-ME)",
          link: "https://github.com/MiaowCham/SPlayer-Next-ME",
        },
        {
          text: "Upstream (SPlayer-Dev/SPlayer-Next)",
          link: "https://github.com/SPlayer-Dev/SPlayer-Next",
        },
      ],
    },
  ],
  sidebar: [
    {
      text: "Guides",
      items: [
        { text: "Download", link: "/en/download" },
        { text: "User Guide", link: "/en/guide" },
        { text: "Streaming Services", link: "/en/streaming" },
        { text: "User Agreement", link: "/en/agreement" },
        { text: "Privacy Policy", link: "/en/privacy" },
        { text: "Fork Notes", link: "/en/fork-notes" },
      ],
    },
    {
      text: "Fork Development",
      items: [
        { text: "Overview & AI Workflow", link: "/en/engineering/" },
        {
          text: "Project Memory",
          collapsed: false,
          items: [
            { text: "Architecture", link: "/engineering/architecture" },
            { text: "Decisions", link: "/engineering/decisions" },
            { text: "AGENTS", link: "/engineering/agents" },
            { text: "Third-party Notices", link: "/engineering/third-party-notices" },
          ],
        },
        {
          text: "Technical Notes",
          collapsed: false,
          items: [
            { text: "Lyric Hooks & Upstream Sync", link: "/engineering/amll-hooks" },
            { text: "Default Lyric Renderer Hooks", link: "/engineering/lyric-dom-hooks" },
            { text: "Lyric Versions & Audition", link: "/engineering/lyric-manager" },
            { text: "Chinese Pronunciation Filter", link: "/engineering/pronunciation-filter" },
            { text: "AM-style Backgrounds", link: "/engineering/apple-music-background" },
          ],
        },
      ],
    },
    {
      text: "Plugins",
      items: [
        { text: "Overview and Architecture", link: "/en/plugins/" },
        { text: "Using Plugins", link: "/en/plugins-usage" },
        {
          text: "Plugin Development",
          link: "/en/plugins/development",
          collapsed: false,
          items: [
            { text: "Plugin API Levels", link: "/en/plugins/changelog" },
            { text: "Common APIs", link: "/en/plugins/api" },
            { text: "Source Resolution", link: "/en/plugins/source" },
            { text: "Playback Control", link: "/en/plugins/control" },
            { text: "Plugin Updates", link: "/en/plugins/update" },
          ],
        },
        { text: "LX Compatibility", link: "/en/plugins/lx" },
      ],
    },
    {
      text: "Interfaces",
      items: [
        { text: "External API (HTTP)", link: "/en/api" },
        { text: "WebSocket API", link: "/en/socket" },
        { text: "MCP", link: "/en/mcp" },
      ],
    },
    {
      text: "Development",
      items: [
        { text: "Native Modules", link: "/en/native" },
        { text: "Type Reference", link: "/en/types" },
        { text: "Contributing", link: "/en/contributing" },
      ],
    },
    {
      text: "Troubleshooting",
      items: [
        { text: "Debug Mode and Errors", link: "/en/troubleshooting/debug" },
        { text: "Common macOS Issues", link: "/en/troubleshooting/macos" },
        { text: "macOS Reports a Damaged App", link: "/en/troubleshooting/macos-damaged" },
        { text: "Windows 7 Compatibility", link: "/en/troubleshooting/windows7" },
        { text: "Ubuntu Sandbox Startup Failure", link: "/en/troubleshooting/ubuntu-sandbox" },
        { text: "Linux Wayland Compatibility", link: "/en/troubleshooting/wayland" },
      ],
    },
  ],
  outline: { level: [2, 3], label: "On this page" },
  footer: {
    message: `Released under AGPL-3.0 | <a href="${base}en/agreement">User Agreement</a> | <a href="${base}en/privacy">Privacy Policy</a> | <a href="${base}en/fork-notes">Fork Notes</a>`,
    copyright: "Copyright © 2025-present imsyy",
  },
  editLink: {
    pattern:
      "https://github.com/MiaowCham/SPlayer-Next-ME/blob/feat/lyrics-manager-dev/docs/:path?plain=1",
    text: "View or edit this page",
  },
  lastUpdated: {
    text: "Last updated",
    formatOptions: { dateStyle: "medium", timeStyle: "short" },
  },
};

const appearanceBootstrapScript = `(()=>{try{const e=localStorage.getItem("vitepress-theme-appearance")||"auto",t=e==="dark"||(e==="auto"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",t)}catch(e){document.documentElement.classList.toggle("dark",matchMedia("(prefers-color-scheme: dark)").matches)}})();`;
const appearanceBootstrapStyle = `html{background:#fff;color-scheme:light}html.dark{background:#1b1b1f;color-scheme:dark}`;
const appearanceBootstrap = `<script data-cfasync="false" id="appearance-bootstrap">${appearanceBootstrapScript}</script><style>${appearanceBootstrapStyle}</style>`;

export default defineConfig({
  base,
  // 在首次绘制前应用主题；data-cfasync 可避免 Cloudflare Rocket Loader 延迟执行。
  transformHtml(code) {
    return code.replace("<head>", `<head>${appearanceBootstrap}`);
  },
  // pnpm 为同版 Vite 建立了不同的 peer 依赖实例，运行时插件接口一致。
  vite: {
    plugins: [rootDocsPlugin(), llmstxt({ workDir: "en" })] as unknown as NonNullable<
      UserConfig["vite"]
    >["plugins"],
  },
  title: "SPlayer Next ME",
  markdown: {
    math: true,
    config(md) {
      const defaultFence = md.renderer.rules.fence;
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        if (token.info.trim().split(/\s+/)[0] === "mermaid") {
          return `<div class="mermaid-diagram" data-mermaid-code="${encodeURIComponent(token.content)}"></div>\n`;
        }
        return defaultFence
          ? defaultFence(tokens, idx, options, env, self)
          : self.renderToken(tokens, idx, options);
      };
    },
  },
  srcExclude: ["superpowers/**"],
  head: [
    [
      "script",
      { "data-cfasync": "false", id: "appearance-bootstrap-head" },
      appearanceBootstrapScript,
    ],
    ["style", {}, appearanceBootstrapStyle],
    ["link", { rel: "icon", href: `${base}favicon.png` }],
    ["meta", { name: "author", content: "imsyy, MiaowCham" }],
    [
      "meta",
      {
        name: "keywords",
        content:
          "SPlayer,SPlayer-Next-ME,MiaowCham,music player,desktop lyrics,lyric management,streaming,Electron,Vue3,Rust",
      },
    ],
  ],
  locales: {
    root: {
      label: "简体中文",
      lang: "zh-CN",
      description: "SPlayer Next ME：以歌词体验为重心的桌面音乐播放器分支",
      themeConfig: zhTheme,
    },
    en: {
      label: "English",
      lang: "en-US",
      link: "/en/",
      description: "SPlayer Next ME: a desktop music player branch focused on the lyric experience",
      themeConfig: enTheme,
    },
  },
  themeConfig: {
    logo: "/favicon.png",
    siteTitle: 'SPlayer Next <span class="me-mark">ME</span>',
    socialLinks,
    search: {
      provider: "local",
      options: {
        locales: {
          root: {
            translations: {
              button: {
                buttonText: "搜索文档",
                buttonAriaLabel: "搜索文档",
              },
              modal: {
                displayDetails: "显示详细列表",
                resetButtonTitle: "清除查询条件",
                backButtonTitle: "关闭搜索",
                noResultsText: "没有找到相关结果",
                footer: {
                  selectText: "选择",
                  navigateText: "切换",
                  closeText: "关闭",
                },
              },
            },
          },
        },
      },
    },
  },
});
