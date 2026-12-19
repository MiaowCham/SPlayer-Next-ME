import fs from "node:fs";
import path from "node:path";
import type { Plugin, ViteDevServer } from "vite";

interface RootDocSpec {
  /** 仓库根目录中的源文件名 */
  source: string;
  /** 生成到 docs/engineering 下的镜像文件名 */
  target: string;
  /** 文档站中的路由 */
  route: string;
}

const BRANCH_REF = "feat/lyrics-manager-dev";
const REPO_URL = `https://github.com/MiaowCham/SPlayer-Next-ME/blob/${BRANCH_REF}`;

/** 仓库根目录需要同步到文档站的项目文档 */
export const ROOT_DOCS: RootDocSpec[] = [
  { source: "AGENTS.md", target: "agents.md", route: "/engineering/agents" },
  { source: "ARCHITECTURE.md", target: "architecture.md", route: "/engineering/architecture" },
  { source: "DECISIONS.md", target: "decisions.md", route: "/engineering/decisions" },
  {
    source: "THIRD_PARTY_NOTICES.md",
    target: "third-party-notices.md",
    route: "/engineering/third-party-notices",
  },
];

const ROOT_DOC_ROUTES = new Map(ROOT_DOCS.map((doc) => [doc.source, doc.route]));

/**
 * 将仓库根目录文档中的相对链接改写为文档站路由或 GitHub 源文件地址
 * @param markdown - 根目录 Markdown 原文
 * @returns 适合生成到文档站的 Markdown
 */
export const rewriteRootDocLinks = (markdown: string): string => {
  return markdown.replace(/\]\(([^)\s]+)(\s+"[^"]*")?\)/g, (match, raw: string, title = "") => {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(raw)) return match;
    const hashIndex = raw.indexOf("#");
    const rawPath = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
    const hash = hashIndex >= 0 ? raw.slice(hashIndex) : "";
    if (!rawPath) return match;

    const normalized = rawPath.replace(/\\/g, "/").replace(/^\.\//, "");
    let route: string | undefined;
    if (/^docs\/engineering\/?$/.test(normalized)) {
      route = "/engineering/";
    } else if (normalized.startsWith("docs/engineering/") && normalized.endsWith(".md")) {
      const name = normalized.slice("docs/engineering/".length, -3);
      route = name === "index" ? "/engineering/" : `/engineering/${name}`;
    } else if (ROOT_DOC_ROUTES.has(normalized)) {
      route = ROOT_DOC_ROUTES.get(normalized);
    } else if (normalized.startsWith("docs/") && normalized.endsWith(".md")) {
      const name = normalized.slice("docs/".length, -3);
      route = name === "index" ? "/" : `/${name}`;
    }

    if (route) return `](${route}${hash}${title})`;
    // 仓库内其他文件不在文档站中，改为指向本分支的 GitHub 源文件
    return `](${REPO_URL}/${normalized}${hash}${title})`;
  });
};

/** 生成单页的源文件提示、持久链接设置与改写后的正文 */
const renderMirror = (doc: RootDocSpec, content: string): string => {
  const sourceUrl = `${REPO_URL}/${doc.source}`;
  return [
    "---",
    "editLink: false",
    "lastUpdated: false",
    "---",
    "",
    `> 本页由仓库根目录的 [${doc.source}](${sourceUrl}) 自动同步生成；请修改根文件，不要直接编辑站点镜像。`,
    "",
    rewriteRootDocLinks(content.replace(/\r\n/g, "\n")),
  ].join("\n");
};

/**
 * 将根目录项目文档同步为 docs/engineering 下的站点页面
 * @param doc - 需要同步的根目录文档
 * @param repoRoot - 仓库根目录
 * @returns 生成内容是否发生变化
 */
const syncRootDoc = (doc: RootDocSpec, repoRoot: string): boolean => {
  const sourcePath = path.join(repoRoot, doc.source);
  const targetDir = path.join(repoRoot, "docs", "engineering");
  const targetPath = path.join(targetDir, doc.target);
  const content = fs.readFileSync(sourcePath, "utf8");
  const output = renderMirror(doc, content);
  if (fs.existsSync(targetPath) && fs.readFileSync(targetPath, "utf8") === output) return false;
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(targetPath, output, "utf8");
  return true;
};

/**
 * 同步全部根目录项目文档；在读取站点配置与启动文档站前调用
 * @param repoRoot - 仓库根目录
 */
export const syncRootDocs = (repoRoot = process.cwd()): void => {
  for (const doc of ROOT_DOCS) syncRootDoc(doc, repoRoot);
};

/**
 * 开发模式下监听根目录文档变更并更新镜像页面
 * @param repoRoot - 仓库根目录
 * @returns 监听根文档变更的 Vite 插件
 */
export const rootDocsPlugin = (repoRoot = process.cwd()): Plugin => {
  let server: ViteDevServer | undefined;
  const syncChangedFile = (file: string): void => {
    if (!server) return;
    const absolute = path.resolve(file);
    const doc = ROOT_DOCS.find((entry) => path.resolve(repoRoot, entry.source) === absolute);
    if (!doc) return;
    try {
      if (syncRootDoc(doc, repoRoot)) server.ws.send({ type: "full-reload" });
    } catch (error) {
      server.config.logger.error(`[root-docs] 同步 ${doc.source} 失败: ${String(error)}`);
    }
  };

  return {
    name: "splayer:root-docs-sync",
    enforce: "pre",
    configureServer(devServer) {
      server = devServer;
      for (const doc of ROOT_DOCS) devServer.watcher.add(path.resolve(repoRoot, doc.source));
      devServer.watcher.on("add", syncChangedFile);
      devServer.watcher.on("change", syncChangedFile);
    },
  };
};
