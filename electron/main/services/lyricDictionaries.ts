import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type {
  LyricDictionaryId,
  LyricDictionaryItemStatus,
  LyricDictionaryListStatus,
} from "@shared/types/lyricEnhancement";
import { isDev } from "@main/utils/config";
import { defaultCacheDir } from "@main/utils/paths";
import { broadcast } from "@main/utils/broadcast";
import type { KoreanReadingDict } from "./koreanReading";
import type { RussianLatinDict } from "./russianReading";

interface DictFileSpec {
  name: string;
  sha256: string;
  bytes?: number;
  urls: string[];
  localFallback?: string;
}

interface DictSpec {
  id: LyricDictionaryId;
  version: string;
  totalBytes: number;
  files: DictFileSpec[];
}

const root = path.join(defaultCacheDir, "lyric-dictionary");
const repoRawBase =
  "https://raw.githubusercontent.com/MiaowCham/SPlayer-Next-ME/main/resources/lyric-dictionaries/";
const repoJsdelivrBase =
  "https://cdn.jsdelivr.net/gh/MiaowCham/SPlayer-Next-ME@main/resources/lyric-dictionaries/";
const repoProxyBase = `https://gh-proxy.com/${repoRawBase}`;

const JA_HASHES: Record<string, string> = {
  "base.dat.gz": "0803327762e1c93ca731e4319ab8343340f2806bb84941207782cde9d2d5a8eb",
  "cc.dat.gz": "02b7631be0d4de3a1a75cd9f9cc51536e4f94c9e6b389b813e06ba0f6e7de765",
  "check.dat.gz": "193ae0035fff6fe812b58d9ee730e7a7d7ee601d918481ce51075c58114f6cc9",
  "tid_map.dat.gz": "33efd5ffd87a70f669add093fa39dee44341d58f940844ef107c8fd98bb795b2",
  "tid_pos.dat.gz": "60dbfc99a6ab993f30c5dab648bec6ad7f9aaefa5c14e1843837d95e509f8895",
  "tid.dat.gz": "d43d831cb6fb0f0a411739cd287a6d5e998e121a8daca614df14a81a0dcac586",
  "unk_char.dat.gz": "9a8e86fd9aff32d323fbb59f5a7006f05927a11f8173c90712cc56293aeb3225",
  "unk_compat.dat.gz": "50f60aa29bc2e86c2903ab8c825bb6fa604d2b294d96941c1d3924259791899d",
  "unk_invoke.dat.gz": "6b210889548457c3006913afd12c8b525562255f2709e404604be9614a25e94c",
  "unk_map.dat.gz": "6df12460e5477230bb6fd9641def918b699fc0a8868016b6c9f794488630509b",
  "unk_pos.dat.gz": "5b183a29f281acc7e0542beca47b83f7985047c0a2d27e78a66f32276be5ad11",
  "unk.dat.gz": "f7f991cdeb9bfd3e9c0e4577cc50ee0815a11c508cccd444a9d3ab3c81521100",
};

const DICTS: Record<LyricDictionaryId, DictSpec> = {
  ja: {
    id: "ja",
    version: "kuromoji-0.1.2",
    totalBytes: 18_300_000,
    files: Object.entries(JA_HASHES).map(([name, sha256]) => ({
      name,
      sha256,
      urls: [`https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/${name}`],
    })),
  },
  "zh-pinyin": {
    id: "zh-pinyin",
    version: "pinyin-pro-3.29.3",
    totalBytes: 324448,
    files: [
      {
        name: "index.js",
        sha256: "b57bcbfea4b3fb2bdfc581e6c36f429488e17aa3621da2342a5bda61e8a5e367",
        bytes: 324448,
        urls: ["https://cdn.jsdelivr.net/npm/pinyin-pro@3.29.3/dist/index.js"],
      },
    ],
  },
  "yue-jyutping": {
    id: "yue-jyutping",
    version: "to-jyutping-3.1.1",
    totalBytes: 388824,
    files: [
      {
        name: "index.cjs",
        sha256: "d5ae976e7d9871e346e72f61edeabc8c8bfdf618387d2c943d6aa41702b7b036",
        bytes: 388824,
        urls: ["https://cdn.jsdelivr.net/npm/to-jyutping@3.1.1/dist/index.cjs"],
      },
    ],
  },
  ko: {
    id: "ko",
    version: "ko-romanization-1.0.0",
    totalBytes: 2050,
    files: [
      {
        name: "ko-romanization-v1.json",
        sha256: "6aa8ca97ddcad560cfaccffab7160b81957df1ef496d749011a83ca00a52f74f",
        bytes: 2050,
        urls: [
          `${repoJsdelivrBase}ko-romanization-v1.json`,
          `${repoProxyBase}ko-romanization-v1.json`,
          `${repoRawBase}ko-romanization-v1.json`,
        ],
        localFallback: path.join(
          process.cwd(),
          "resources/lyric-dictionaries/ko-romanization-v1.json",
        ),
      },
    ],
  },
  ru: {
    id: "ru",
    version: "ru-latin-1.0.0",
    totalBytes: 946,
    files: [
      {
        name: "ru-latin-v1.json",
        sha256: "b2303a3d5650a17833710df000e466482ae1a1ccfee2d6fe56adb4174a5bb9b4",
        bytes: 946,
        urls: [
          `${repoJsdelivrBase}ru-latin-v1.json`,
          `${repoProxyBase}ru-latin-v1.json`,
          `${repoRawBase}ru-latin-v1.json`,
        ],
        localFallback: path.join(process.cwd(), "resources/lyric-dictionaries/ru-latin-v1.json"),
      },
    ],
  },
};

export const DICTIONARY_IDS = Object.keys(DICTS) as LyricDictionaryId[];

const dynamicRequire = createRequire(import.meta.url);
const stateMap = new Map<LyricDictionaryId, LyricDictionaryItemStatus>(
  DICTIONARY_IDS.map((id) => [
    id,
    { id, state: "missing", version: DICTS[id].version, received: 0, total: DICTS[id].totalBytes },
  ]),
);

let controller: AbortController | null = null;
let activeId: LyricDictionaryId | null = null;
let lastBroadcast = 0;
let onRemoveJa: (() => Promise<void>) | null = null;
let koCache: KoreanReadingDict | null = null;
let ruCache: RussianLatinDict | null = null;

/** 注册日语词典移除前的 worker 清理回调 */
export function registerJaRemover(handler: () => Promise<void>): void {
  onRemoveJa = handler;
}

/** 获取指定词典的本地存储目录 */
export function getLyricDictionaryDir(id: LyricDictionaryId): string {
  return path.join(root, DICTS[id].version);
}

/** 生成当前全部词典状态快照 */
function snapshot(): LyricDictionaryListStatus {
  return {
    state: activeId ? "downloading" : "idle",
    items: DICTIONARY_IDS.map((id) => ({ ...stateMap.get(id)! })),
  };
}

/** 推送词典状态变更，下载过程中节流 */
function emitStatus(force = false): void {
  const now = Date.now();
  if (!force && now - lastBroadcast < 200) return;
  lastBroadcast = now;
  broadcast("lyricEnhancement:dictionaryStatus", snapshot(), !force);
}

/** 检查单个词典是否已完整安装 */
export async function isLyricDictionaryInstalled(id: LyricDictionaryId): Promise<boolean> {
  const spec = DICTS[id];
  const dir = getLyricDictionaryDir(id);
  try {
    const sentinel = await fs.readFile(path.join(dir, "complete"), "utf8");
    if (sentinel.trim() !== spec.version) return false;
    await Promise.all(spec.files.map((file) => fs.access(path.join(dir, file.name))));
    return true;
  } catch {
    return false;
  }
}

/** 读取全部离线词典状态并刷新磁盘实际安装情况 */
export async function getLyricDictionaryListStatus(): Promise<LyricDictionaryListStatus> {
  await Promise.all(
    DICTIONARY_IDS.map(async (id) => {
      const current = stateMap.get(id)!;
      if (activeId === id) return;
      const installed = await isLyricDictionaryInstalled(id);
      if (installed) {
        current.state = "ready";
        current.received = current.total;
        current.error = undefined;
      } else if (current.state === "ready") {
        current.state = "missing";
        current.received = 0;
      }
    }),
  );
  return snapshot();
}

/** 取消正在进行的词典下载 */
export function cancelLyricDictionaryDownload(): void {
  controller?.abort();
}

/** 在 Windows 上重试 rename 以避开短暂占用 */
async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt < 4 && (code === "EPERM" || code === "EBUSY")) {
        await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }
}

/** 按镜像顺序下载单个文件并校验 SHA-256 */
async function downloadFile(
  file: DictFileSpec,
  signal: AbortSignal,
  onBytes: (delta: number) => void,
): Promise<Buffer> {
  let lastError: unknown;
  for (const url of file.urls) {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      const reader = response.body.getReader();
      const chunks: Buffer[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > 7 * 1024 * 1024) throw new Error("词典文件超出大小限制");
        chunks.push(Buffer.from(value));
        onBytes(value.byteLength);
      }
      const data = Buffer.concat(chunks);
      const hash = createHash("sha256").update(data).digest("hex");
      if (hash !== file.sha256) throw new Error("词典文件校验失败");
      return data;
    } catch (error) {
      if (signal.aborted) throw error;
      lastError = error;
    }
  }
  if (isDev && file.localFallback) {
    const data = await fs.readFile(file.localFallback);
    const hash = createHash("sha256").update(data).digest("hex");
    if (hash !== file.sha256) throw new Error("本地词典文件校验失败");
    onBytes(data.byteLength);
    return data;
  }
  throw lastError instanceof Error ? lastError : new Error("词典下载失败");
}

/** 下载并原子安装指定离线词典 */
export async function downloadLyricDictionaryItem(
  id: LyricDictionaryId,
): Promise<LyricDictionaryListStatus> {
  if (activeId) return snapshot();
  const spec = DICTS[id];
  const item = stateMap.get(id)!;
  const abort = new AbortController();
  controller = abort;
  activeId = id;
  item.state = "downloading";
  item.received = 0;
  item.total = spec.totalBytes;
  item.bytesPerSecond = 0;
  item.error = undefined;
  emitStatus(true);

  const staging = path.join(root, `.download-${randomUUID()}`);
  const startedAt = Date.now();
  let downloaded = 0;
  try {
    await fs.mkdir(staging, { recursive: true });
    for (const file of spec.files) {
      if (abort.signal.aborted) throw new Error("已取消下载");
      const data = await downloadFile(file, abort.signal, (delta) => {
        downloaded += delta;
        item.received = Math.min(downloaded, Math.max(downloaded, item.total));
        const elapsed = Math.max(0.2, (Date.now() - startedAt) / 1000);
        item.bytesPerSecond = Math.round(downloaded / elapsed);
        emitStatus(false);
      });
      await fs.writeFile(path.join(staging, file.name), data);
    }
    await fs.writeFile(path.join(staging, "complete"), spec.version, "utf8");
    const destination = getLyricDictionaryDir(id);
    await fs.rm(destination, { recursive: true, force: true });
    await renameWithRetry(staging, destination);
    item.state = "ready";
    item.received = downloaded || item.total;
    item.total = downloaded || item.total;
    item.bytesPerSecond = undefined;
    item.error = undefined;
  } catch (error) {
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
    if (abort.signal.aborted) {
      item.state = (await isLyricDictionaryInstalled(id)) ? "ready" : "missing";
      item.error = undefined;
    } else {
      item.state = "error";
      item.error = error instanceof Error ? error.message : String(error);
    }
    item.bytesPerSecond = undefined;
  } finally {
    if (controller === abort) controller = null;
    if (activeId === id) activeId = null;
    emitStatus(true);
  }
  return snapshot();
}

/** 移除指定离线词典并清理动态加载缓存 */
export async function removeLyricDictionaryItem(
  id: LyricDictionaryId,
): Promise<LyricDictionaryListStatus> {
  if (activeId === id) cancelLyricDictionaryDownload();
  if (id === "ja" && onRemoveJa) await onRemoveJa();
  const dir = getLyricDictionaryDir(id);
  if (id === "zh-pinyin" || id === "yue-jyutping") {
    const filePath = path.join(dir, DICTS[id].files[0].name);
    delete dynamicRequire.cache[filePath];
  }
  if (id === "ko") koCache = null;
  if (id === "ru") ruCache = null;
  await fs.rm(dir, { recursive: true, force: true });
  const item = stateMap.get(id)!;
  item.state = "missing";
  item.received = 0;
  item.bytesPerSecond = undefined;
  item.error = undefined;
  emitStatus(true);
  return snapshot();
}

/** 动态加载已下载的汉语拼音词典模块 */
export async function loadPinyinPro(): Promise<{
  pinyin: (text: string, options: { type: "array"; nonZh: "spaced"; toneType: "none" }) => string[];
} | null> {
  if (!(await isLyricDictionaryInstalled("zh-pinyin"))) return null;
  const filePath = path.join(getLyricDictionaryDir("zh-pinyin"), "index.js");
  return dynamicRequire(filePath);
}

/** 动态加载已下载的粤拼词典模块 */
export async function loadToJyutping(): Promise<{
  getJyutpingList: (text: string) => Array<[string, string | null]>;
} | null> {
  if (!(await isLyricDictionaryInstalled("yue-jyutping"))) return null;
  const filePath = path.join(getLyricDictionaryDir("yue-jyutping"), "index.cjs");
  return dynamicRequire(filePath);
}

/** 动态加载已下载的韩语发音词典 JSON */
export async function loadKoreanDict(): Promise<KoreanReadingDict | null> {
  if (!(await isLyricDictionaryInstalled("ko"))) {
    koCache = null;
    return null;
  }
  if (koCache) return koCache;
  const raw = await fs.readFile(
    path.join(getLyricDictionaryDir("ko"), "ko-romanization-v1.json"),
    "utf8",
  );
  koCache = JSON.parse(raw) as KoreanReadingDict;
  return koCache;
}

/** 动态加载已下载的俄语拉丁化词典 JSON */
export async function loadRussianDict(): Promise<RussianLatinDict | null> {
  if (!(await isLyricDictionaryInstalled("ru"))) {
    ruCache = null;
    return null;
  }
  if (ruCache) return ruCache;
  const raw = await fs.readFile(path.join(getLyricDictionaryDir("ru"), "ru-latin-v1.json"), "utf8");
  ruCache = JSON.parse(raw) as RussianLatinDict;
  return ruCache;
}
