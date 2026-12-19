import { detectChineseReading, localReadings } from "./localReading";
import { getLocale } from "@main/utils/i18n";
import { formatCompletion, parseCompletion } from "@shared/lyricCompletionText";
import { trace } from "./lyricTrace";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { writeFile } from "atomically";
import { store } from "@main/store";
import { defaultCacheDir } from "@main/utils/paths";
import {
  defaultCompletion,
  type CompletionKind,
  type CompletionOptions,
} from "@shared/lyricCompletion";
import type { LyricLine } from "@shared/types/lyrics";
import type {
  LyricEnhancementRequest,
  LyricEnhancementResult,
} from "@shared/types/lyricEnhancement";
import { enhanceLyrics, clearLyricEnhancementCache } from "./lyricEnhancement";
import { validRequest } from "./lyricEnhancementService";
import { matchesLocale } from "./lyricEnhancementCore";
import { translateLines } from "./lyricCompletionProviders";

const root = path.join(defaultCacheDir, "lyric-enhancement", "versions");
type Entry = {
  text: string;
  words?: string[];
  translation?: LyricLine["generatedTranslation"];
  pronunciation?: LyricLine["generatedPronunciation"];
  readingLanguage?: LyricLine["language"];
};
type Snapshot = { deleted?: boolean; rows: Record<string, Entry> };
const jobs = new Map<string, Promise<Snapshot>>();
let epoch = 0;

/** 兼容旧缓存和模型返回的声调，保留 ü、原文数字和标点 */
function stripReadingTones(text: string, source: string): string {
  const plain = text
    .normalize("NFD")
    .replace(/([aeioumn]\u0308?)[\u0300\u0301\u0304\u030c]/giu, "$1")
    .normalize("NFC");
  return plain.replace(/(?<![a-zü])([a-zü]{1,7})([1-9])(?=$|[^0-9])/giu, (token, word: string) =>
    source.toLowerCase().includes(token.toLowerCase()) ? token : word,
  );
}

/** 编辑视图与播放共用映射，单时间片只显示整行发音 */
function overlayRow(line: LyricLine, row: Entry): LyricLine {
  if (row.translation)
    return {
      ...line,
      translatedLyric: row.text,
      generatedTranslation: row.translation,
    };
  if (row.pronunciation) {
    const source = line.words.map((w) => w.word).join("");
    const language = row.readingLanguage ?? line.language;
    const chinese =
      language === "zh-CN" ||
      language === "yue" ||
      (!["ja", "ko"].includes(language ?? "") &&
        !/[\u0400-\u04FF]/u.test(source) &&
        /\p{Script=Han}/u.test(source) &&
        !/[ぁ-ヺ가-힣]/u.test(source));
    const aligned =
      !line.isLineLyric &&
      line.words.length > 1 &&
      row.pronunciation.alignment !== "line" &&
      row.words?.length === line.words.length &&
      row.words.some((w) => w.trim());
    return {
      ...line,
      romanLyric: chinese ? stripReadingTones(row.text, source) : row.text,
      language: row.readingLanguage ?? line.language,
      generatedPronunciation: aligned
        ? row.pronunciation
        : { ...row.pronunciation, alignment: "line" },
      preserveRomanizationSpacing: true,
      words: line.words.map((word, j) => ({
        ...word,
        romanWord: aligned
          ? chinese
            ? stripReadingTones(row.words?.[j] ?? "", word.word)
            : (row.words?.[j] ?? "")
          : "",
      })),
    };
  }

  return line;
}

/** 清理时取消旧任务的写入资格 */
export async function clearCompletions() {
  epoch++;
  jobs.clear();
  await clearLyricEnhancementCache();
}

/** 用正文和重复次数匹配管理预览与播放器中经过过滤的行 */
function rowKeys(lines: LyricLine[]) {
  const counts = new Map<string, number>();
  return lines.map((line) => {
    const text = line.words
      .map((w) => w.word)
      .join("")
      .replace(/\s+/gu, " ")
      .trim();
    const key = JSON.stringify([line.isBG, text]);
    const index = counts.get(key) ?? 0;
    counts.set(key, index + 1);
    return JSON.stringify([key, index]);
  });
}

/** 重建只覆盖目标字段，不把来源发音当作新生成结果 */
async function generate(
  request: LyricEnhancementRequest,
  kind: CompletionKind,
  options: CompletionOptions,
): Promise<Snapshot> {
  const manual = request.action === "generate" || request.action === "switch";
  if (kind === "translation" && !options.target) throw Error("请填写目标语言");
  const target = kind === "translation" ? options.target : request.locale || getLocale();
  const keys = rowKeys(request.lines);
  const ids = request.lines.flatMap((line, i) => {
    const text = line.words
      .map((w) => w.word)
      .join("")
      .trim();
    if (!text) return [];
    if (kind === "translation")
      return !manual && (line.translatedLyric.trim() || matchesLocale(text, target, line.language))
        ? []
        : [i];
    return !manual && (line.romanLyric.trim() || line.words.some((w) => w.romanWord?.trim()))
      ? []
      : [i];
  });
  trace("selection", { kind, manual, target, ids, keys });
  const rows: Record<string, Entry> = {};
  if (!ids.length) {
    if (manual) throw Error("没有可补全的歌词行");
    return { rows };
  }
  const lines = ids.map((i) => {
    const line = request.lines[i];
    return kind === "translation"
      ? { ...line, translatedLyric: "", generatedTranslation: undefined }
      : {
          ...line,
          romanLyric: "",
          generatedPronunciation: undefined,
          words: line.words.map((w) => ({ ...w, romanWord: "" })),
        };
  });
  if (kind === "translation" && options.provider !== "llm") {
    const result = await translateLines(
      lines.map((l) => l.words.map((w) => w.word).join("")),
      target,
      options,
    );
    if (result.length !== lines.length) throw Error("翻译行数不匹配");
    result.forEach((text, i) => {
      if (text?.trim())
        rows[keys[ids[i]]] = { text, translation: { method: "api", language: target } };
    });
  } else {
    const mode = options.pronunciationMode;
    const reading =
      request.chineseReading ?? detectChineseReading(request.lines, request.songTitle ?? "");
    const localResult =
      kind === "pronunciation" && mode !== "llm"
        ? await localReadings(lines, reading, !!request.chineseReading)
        : { lines, warnings: [] };
    const base = {
      ...request,
      locale: target,
      chineseReading: reading,
      lines: localResult.lines,
      translate: kind === "translation",
      rebuild: manual,
    };
    let output = await enhanceLyrics({
      ...base,
      pronunciation: kind === "translation" ? "off" : mode === "llm" ? "llm" : "dictionary",
    });
    output = { ...output, warnings: [...localResult.warnings, ...output.warnings] };
    if (kind === "pronunciation" && mode === "hybrid") {
      const refined = await enhanceLyrics({ ...base, lines: output.lines, pronunciation: "llm" });
      output = { lines: refined.lines, warnings: [...output.warnings, ...refined.warnings] };
    }
    output.lines.forEach((line, i) => {
      const key = keys[ids[i]];
      if (kind === "translation" && line.generatedTranslation)
        rows[key] = { text: line.translatedLyric, translation: line.generatedTranslation };
      if (kind === "pronunciation" && line.generatedPronunciation)
        rows[key] = {
          text: line.romanLyric,
          pronunciation: line.generatedPronunciation,
          readingLanguage: line.language,
          words: line.words.map((w) => w.romanWord ?? ""),
        };
    });
    if (!Object.keys(rows).length && output.warnings.length)
      throw Error(output.warnings.join(" · "));
  }
  if (manual && !Object.keys(rows).length) throw Error("没有可补全的歌词行");
  return { rows };
}

/** 从版本缓存读取补全，删除后保留停用标记，防止自动立即重建 */
export async function completeVersion(
  request: LyricEnhancementRequest,
): Promise<LyricEnhancementResult> {
  if (
    !validRequest(request) ||
    !["read", "auto", "generate", "delete", "edit", "switch"].includes(request.action ?? "")
  )
    return { lines: [], warnings: ["无效的补全请求"] };
  const options = { ...defaultCompletion, ...store.get("lyric.completion") };
  // 使用本次界面语言隔离缓存，避免切换语言时读到上一种翻译
  options.target = options.target.trim() || request.locale || getLocale();
  trace("config", { options });
  const lines = request.lines.slice();
  const keys = rowKeys(lines);
  const warnings: string[] = [];
  await Promise.all(
    (["translation", "pronunciation"] as const).map(async (kind) => {
      const enabled =
        kind === "translation" ? options.translationEnabled : options.pronunciationEnabled;
      const automatic =
        kind === "translation" ? options.translationAuto : options.pronunciationAuto;
      const selected = request.kind === kind;
      trace("policy", { kind, enabled, automatic, selected });
      if (!enabled && request.action === "auto") return;
      const name = createHash("sha256")
        .update(
          JSON.stringify([
            request.versionKey,
            kind,
            kind === "translation" ? options.target : (request.chineseReading ?? ""),
          ]),
        )
        .digest("hex");
      const file = path.join(root, name + ".json");
      try {
        let snapshot: Snapshot | undefined;
        try {
          snapshot = JSON.parse(await fs.readFile(file, "utf8"));
          if (snapshot) {
            // 旧版本使用了未经空白归一化的正文键
            const normalized: Snapshot["rows"] = {};
            for (const [raw, entry] of Object.entries(snapshot.rows)) {
              const [key, index] = JSON.parse(raw);
              const [bg, text] = JSON.parse(key);
              let n = index;
              let id = JSON.stringify([JSON.stringify([bg, text.replace(/\s+/gu, " ")]), n]);
              while (normalized[id])
                id = JSON.stringify([JSON.stringify([bg, text.replace(/\s+/gu, " ")]), ++n]);
              normalized[id] = entry;
            }
            snapshot.rows = normalized;
          }
          trace("cache.hit", { kind, name, snapshot });
        } catch (error) {
          snapshot = undefined;
          trace("cache.miss", { kind, name, error });
        }
        if (selected && request.action === "edit") {
          const change = request.edit;
          if (!change || !enabled || !snapshot || snapshot.deleted || jobs.has(file))
            throw Error("补全状态已变化，请重新打开");
          const baseline = request.lines.map((line, i) => {
            const row = snapshot?.rows[keys[i]];
            return row ? overlayRow(line, row) : line;
          });
          if (formatCompletion(baseline, kind, change.format) !== change.original)
            throw Error("补全内容已变化，请重新打开");
          const edited = parseCompletion(change.text, baseline, kind, change.format);
          const rows = { ...snapshot.rows };
          edited.forEach((line, i) => {
            const row = rows[keys[i]];
            if (!row || line === baseline[i]) return;
            rows[keys[i]] =
              kind === "translation"
                ? { ...row, text: line.translatedLyric }
                : {
                    ...row,
                    text: line.romanLyric,
                    words: line.words.map((w) => w.romanWord ?? ""),
                  };
          });
          await writeFile(file, JSON.stringify({ rows }));
          snapshot = { rows };
          trace("cache.edit", { kind, name, rows });
        }
        const deleting = selected && request.action === "delete";
        if (
          deleting ||
          (enabled &&
            ((selected && request.action === "generate") ||
              (selected &&
                kind === "pronunciation" &&
                request.action === "switch" &&
                options.pronunciationMode === "dictionary" &&
                !snapshot) ||
              (request.action === "auto" && automatic && !snapshot)))
        ) {
          let job = jobs.get(file);
          trace("job", { kind, deleting, existing: !!job, pending: jobs.size });
          if (!job || deleting || request.action === "generate") {
            if (!job && jobs.size >= 12) throw Error("补全任务较多，请稍后重试");
            const generation = epoch;
            job = (async () => {
              const value: Snapshot = deleting
                ? { deleted: true, rows: {} }
                : await generate(request, kind, options);
              await fs.mkdir(root, { recursive: true });
              if (
                epoch === generation &&
                jobs.get(file) === job &&
                (value.deleted || Object.keys(value.rows).length)
              ) {
                await writeFile(file, JSON.stringify(value));
                trace("cache.write", { kind, name, value });
              } else trace("cache.skip", { kind, name, epoch, generation });
              return value;
            })();
            jobs.set(file, job);
          }
          try {
            snapshot = await job;
          } catch (error) {
            trace("job.error", { kind, error });
            warnings.push(error instanceof Error ? error.message : "歌词补全失败");
          } finally {
            if (jobs.get(file) === job) jobs.delete(file);
          }
        }
        if (!snapshot || snapshot.deleted) return;
        keys.forEach((key, i) => {
          const row = snapshot?.rows[key];
          if (!row) {
            trace("unmatched", { kind, i, key });
            return;
          }
          lines[i] = overlayRow(lines[i], row);
        });
      } catch (error) {
        trace("job.error", { kind, error });
        warnings.push(error instanceof Error ? error.message : "歌词补全失败");
      }
    }),
  );
  return { lines, warnings };
}
