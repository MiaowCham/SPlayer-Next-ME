import type { LyricLine } from "./types/lyrics";
import type { CompletionKind } from "./lyricCompletion";

/** 保留毫秒精度，避免同秒内的记录或片段合并 */
function time(ms: number) {
  const value = Math.max(0, Math.round(ms));
  return (
    String(Math.floor(value / 60000)).padStart(2, "0") +
    ":" +
    String(Math.floor(value / 1000) % 60).padStart(2, "0") +
    "." +
    String(value % 1000).padStart(3, "0")
  );
}

/** 只展示有发音的时间片，未发音的词保留原索引 */
function timed(line: LyricLine) {
  if (
    !line.generatedPronunciation ||
    line.generatedPronunciation.alignment === "line" ||
    line.isLineLyric ||
    line.words.length < 2
  )
    return [];
  return line.words.flatMap((word, index) =>
    word.romanWord
      ? [
          {
            index,
            label: "<" + time(word.startTime) + "," + time(word.endTime) + ">",
            value: word.romanWord,
          },
        ]
      : [],
  );
}

/** 背景人声和逐词时间需要 LNT 的关联能力 */
export function completionTextFormat(
  lines: LyricLine[],
  kind: CompletionKind,
  format: string,
): "lrc" | "lnt" {
  return /^(ttml|lrcn|lnt)/i.test(format) ||
    lines.some((line) => line.isBG || (kind === "pronunciation" && timed(line).length > 0))
    ? "lnt"
    : "lrc";
}

/** 展示与回写共用同一份行序映射，保留同起点及背景声占位 */
function projection(lines: LyricLine[], kind: CompletionKind, format: string) {
  const lnt = completionTextFormat(lines, kind, format) === "lnt";
  const translation = kind === "translation";
  const header = lnt
    ? ["[version:3.0]", translation ? "[translate: format@LNT]" : "[transliteration: format@LNT]"]
    : [];
  let id = 0;
  const rows = lines.map((line) => {
    const label =
      lnt && line.isBG && id > 0
        ? "[x-bg]"
        : "[" + time(line.startTime) + (lnt ? ",L" + ++id : "") + "]";
    const pieces = translation ? [] : timed(line);
    const generated = translation ? line.generatedTranslation : line.generatedPronunciation;
    const body = !generated
      ? ""
      : translation
        ? line.translatedLyric
        : pieces.length
          ? pieces.map((p) => p.label + p.value).join("")
          : line.romanLyric;
    return { label, pieces, generated, body: body.replace(/[\r\n]+/g, " ") };
  });
  return { header, rows };
}

/** 创建可编辑的补全视图，不序列化来源自身的翻译和发音 */
export function formatCompletion(lines: LyricLine[], kind: CompletionKind, format: string): string {
  const { header, rows } = projection(lines, kind, format);
  return [...header, ...rows.map((row) => row.label + row.body)].join("\n");
}

/** 仅接受正文修改，任何行号、时间或片段结构变化都拒绝整次保存 */
export function parseCompletion(
  text: string,
  lines: LyricLine[],
  kind: CompletionKind,
  format: string,
): LyricLine[] {
  const { header, rows } = projection(lines, kind, format);
  const records = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n+$/, "")
    .split("\n");
  if (
    records.length !== rows.length + header.length ||
    header.some((item, i) => item !== records[i])
  )
    throw Error("请保留补全文件头和原始行数");
  return lines.map((line, i) => {
    const { label, pieces, generated, body } = rows[i];
    const record = records[i + header.length];
    if (record === label + body) return line;
    const value = record.slice(label.length);
    const error = new Error(
      "第" + (i + header.length + 1) + "行仅支持修改已补全的正文，请保留原有时间标签",
    );
    if (!generated || !record.startsWith(label) || !value.trim()) throw error;
    if (!pieces.length) {
      if (header.length && /<\s*\d/.test(value)) throw error;
      return kind === "translation"
        ? { ...line, translatedLyric: value }
        : { ...line, romanLyric: value };
    }
    const chunks = value.split(/(?=<\s*\d)/);
    if (chunks.length !== pieces.length) throw error;
    const words = line.words.slice();
    const romanLyric = pieces
      .map((piece, j) => {
        const chunk = chunks[j];
        if (!chunk.startsWith(piece.label) || chunk.length === piece.label.length) throw error;
        const romanWord = chunk.slice(piece.label.length);
        words[piece.index] = { ...words[piece.index], romanWord };
        return romanWord;
      })
      .join("");
    if (!romanLyric.trim()) throw error;
    return { ...line, words, romanLyric };
  });
}
