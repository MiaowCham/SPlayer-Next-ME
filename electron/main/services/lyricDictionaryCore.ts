import { trace } from "./lyricTrace";
import { toKatakana, toRomaji } from "wanakana";
import type { IpadicFeatures } from "kuromoji";
import type { LyricLine } from "@shared/types/lyrics";

type DictionaryToken = Pick<IpadicFeatures, "surface_form" | "reading"> &
  Partial<Pick<IpadicFeatures, "pos" | "pos_detail_1" | "conjugated_form">>;

/**
 * 获取分词的实际读音，修正语法助词的特殊读法
 * @param token - 日语词典分词
 * @returns 假名读音，无读音时返回空字符串
 */
function tokenReading(token: DictionaryToken): string {
  if (token.pos === "助詞") {
    if (token.surface_form === "は") return "ワ";
    if (token.surface_form === "へ") return "エ";
    if (token.surface_form === "を") return "オ";
  }
  return (
    token.reading ?? (/^[\u3040-\u30ffー]+$/u.test(token.surface_form) ? token.surface_form : "")
  );
}

/** 促音在活用词尾被单独切分时，借用后一个词元的起始辅音 */
function readRoman(reading: string, next?: DictionaryToken): string {
  const suffix =
    next && /[っッ]$/u.test(reading)
      ? toRomaji(tokenReading(next)).match(/^[bcdfghjklmnpqrstvwxyz]/iu)?.[0]
      : "";
  return toRomaji(reading) + (suffix ?? "");
}

/**
 * 判断相邻词素是否需要词间空格
 * @param previous - 前一个词素
 * @param token - 当前词素
 * @param gap - 原文词素之间的内容
 * @returns 是否插入空格
 */
function needsWordSpace(
  previous: DictionaryToken | undefined,
  token: DictionaryToken,
  gap: string,
): boolean {
  if (!previous || /[っッ]$/u.test(previous.surface_form)) return false;
  if (/\s/u.test(gap)) return true;
  // 「笑っていた」的进行体单独成词，词尾助动词仍与前词连写
  if (
    previous.pos_detail_1 === "接続助詞" &&
    /^[てで]$/u.test(previous.surface_form) &&
    token.pos === "動詞" &&
    /^い(?:る|た|て|ます)?$/u.test(token.surface_form)
  )
    return true;
  if (
    token.pos === "助動詞" ||
    token.pos_detail_1 === "接尾" ||
    (token.pos === "動詞" && token.pos_detail_1 === "非自立")
  )
    return false;
  if (
    token.pos === "助詞" &&
    token.pos_detail_1 === "接続助詞" &&
    /^[てで]$/u.test(token.surface_form) &&
    (previous.pos === "動詞" || previous.pos === "形容詞" || previous.pos === "助動詞")
  )
    return false;
  return true;
}

/** 通过原文假名锚点取得各时间片的读音边界，复合汉字内部按拍估计 */
function splitReading(parts: string[], reading: string, roman: string): string[] | undefined {
  const kana = toKatakana(reading);
  const source = parts.map((part) => toKatakana(part)).join("");
  if (!/^[\p{Script=Han}ァ-ヺー]+$/u.test(source) || !roman) return;
  const edges = [0];
  let position = 0;
  const runs = source.match(/\p{Script=Han}+|[^\p{Script=Han}]+/gu) ?? [];
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i];
    if (!/\p{Script=Han}/u.test(run)) {
      if (!kana.startsWith(run, position)) return;
      for (let j = 0; j < run.length; j++) edges.push(++position);
      continue;
    }
    const next = runs[i + 1];
    const end = next
      ? i + 2 === runs.length
        ? kana.lastIndexOf(next)
        : kana.indexOf(next, position + 1)
      : kana.length;
    if (end <= position) return;
    const beats = kana.slice(position, end).match(/.[ァィゥェォャュョヮ]*/gu) ?? [];
    for (let j = 1; j <= run.length; j++) {
      const count = Math.round((beats.length * j) / run.length);
      edges.push(position + beats.slice(0, count).join("").length);
    }
    position = end;
  }
  if (position !== kana.length) return;
  let offset = 0;
  let last = 0;
  const pieces = parts.map((part, i) => {
    offset += part.length;
    const k = edges[offset];
    let boundary = toRomaji(kana.slice(0, k)).length;
    // 促音借用后续辅音，拗音按合并后的拼写切分
    if (kana[k - 1] === "ッ" && k < kana.length) boundary++;
    if (/[ァィゥェォャュョヮ]/u.test(kana[k] ?? ""))
      boundary = toRomaji(kana.slice(0, k + 1)).length - 1;
    if (i === parts.length - 1) boundary = roman.length;
    const result = roman.slice(last, boundary);
    last = boundary;
    return result;
  });
  return pieces.join("") === roman && pieces.every(Boolean) ? pieces : undefined;
}

/**
 * 按词典词边界和原片段边界生成日语发音
 * @param line - 原始歌词行
 * @param tokenizer - 日语分词器
 * @param completion - 补全时按完整读音拆分跨片段的复合词
 * @returns 保留原时序的歌词行
 */
export function optimizeJapaneseLine(
  line: LyricLine,
  tokenizer: {
    tokenize: (text: string) => DictionaryToken[];
  },
  completion = false,
): LyricLine {
  const text = line.words.map((word) => word.word).join("");
  if (
    !completion &&
    line.language !== "ja" &&
    (line.language === "ko" ||
      line.language === "zh-CN" ||
      line.language === "yue" ||
      !/[\u3040-\u30ff]/u.test(text))
  )
    return line;
  const tokens = tokenizer.tokenize(text);
  trace("dictionary.tokens", { text, tokens });
  let wholeLine = "";
  let wholeCursor = 0;
  let validWholeLine = true;
  let previousWhole: DictionaryToken | undefined;
  for (const [tokenIndex, token] of tokens.entries()) {
    if (/^\s+$/u.test(token.surface_form)) continue;
    const start = text.indexOf(token.surface_form, wholeCursor);
    if (start < wholeCursor || text.slice(wholeCursor, start).trim()) {
      validWholeLine = false;
      break;
    }
    const reading = tokenReading(token);
    if (reading)
      wholeLine +=
        (needsWordSpace(previousWhole, token, text.slice(wholeCursor, start)) ? " " : "") +
        readRoman(reading, tokens[tokenIndex + 1]);
    else if (/^[\p{P}\p{S}\p{Script=Latin}\p{N}\s]+$/u.test(token.surface_form))
      wholeLine += token.surface_form.trim();
    else {
      validWholeLine = false;
      break;
    }
    wholeCursor = start + token.surface_form.length;
    previousWhole = token;
  }
  if (text.slice(wholeCursor).trim()) validWholeLine = false;
  const fallback: LyricLine =
    validWholeLine && wholeLine
      ? {
          ...line,
          words: line.words.map((word) => {
            const copy = { ...word };
            delete copy.romanWord;
            return copy;
          }),
          romanLyric: wholeLine,
          generatedPronunciation: { method: "dictionary", alignment: "line" },
        }
      : line;
  const output = line.words.map(() => "");
  const ranges: { start: number; end: number }[] = [];
  let offset = 0;
  for (const word of line.words) {
    ranges.push({ start: offset, end: offset + word.word.length });
    offset += word.word.length;
  }
  let cursor = 0;
  let hasPronunciation = false;
  let previousToken: DictionaryToken | undefined;
  for (const [tokenIndex, token] of tokens.entries()) {
    if (/^\s+$/u.test(token.surface_form)) continue;
    const start = text.indexOf(token.surface_form, cursor);
    if (start < cursor || text.slice(cursor, start).trim()) {
      trace("dictionary.fallback", { text, cursor, reason: "词元位置不连续" });
      return fallback;
    }
    const end = start + token.surface_form.length;
    const intersections = ranges.flatMap((range, index) => {
      const a = Math.max(start, range.start);
      const b = Math.min(end, range.end);
      return a < b ? [{ index, a, b, part: text.slice(a, b) }] : [];
    });
    if (!intersections.length) {
      trace("dictionary.fallback", { text, cursor, reason: "词元与时间片无交集" });
      return fallback;
    }
    const reading = tokenReading(token);
    if (!reading) {
      if (/^[\p{P}\p{S}\p{Script=Latin}\p{N}\s]+$/u.test(token.surface_form)) {
        if (previousToken && /[\p{Script=Latin}\p{N}]/u.test(token.surface_form))
          output[intersections[0].index] += " ";
        for (const part of intersections) output[part.index] += part.part;
        cursor = end;
        previousToken = token;
        continue;
      }
      {
        trace("dictionary.fallback", { text, cursor, reason: "词元读音为空" });
        return fallback;
      }
    }
    const roman = readRoman(reading, tokens[tokenIndex + 1]);
    const split =
      completion && intersections.length > 1
        ? splitReading(
            intersections.map((i) => i.part),
            reading,
            roman,
          )
        : undefined;
    let pieces: string[];
    if (intersections.length === 1) {
      pieces = [roman];
    } else if (split) {
      pieces = split;
      trace("dictionary.split", { reading, roman, pieces, intersections });
    } else if (
      toKatakana(token.surface_form) === toKatakana(reading) &&
      /^[\u3040-\u30ffー]+$/u.test(token.surface_form)
    ) {
      let previous = 0;
      pieces = intersections.map((part, index) => {
        let prefix = toRomaji(token.surface_form.slice(0, part.b - start));
        const next = intersections[index + 1]?.part;
        if (part.part.endsWith("っ") || part.part.endsWith("ッ")) {
          const consonant = next && toRomaji(next).match(/^[bcdfghjklmnpqrstvwxyz]/i)?.[0];
          if (consonant) prefix += consonant;
        }
        if (!roman.startsWith(prefix) || prefix.length < previous) return "";
        const result = roman.slice(previous, prefix.length);
        previous = prefix.length;
        return result;
      });
      if (pieces.some((part) => !part) || pieces.join("") !== roman) {
        trace("dictionary.fallback", { text, cursor, reason: "假名切片拼接不一致" });
        return fallback;
      }
    } else if (
      intersections.filter(({ part }) => /[\p{Script=Han}]/u.test(part)).length === 1 &&
      intersections.every(({ part }) => /^[\p{Script=Han}\u3040-\u30ffー]+$/u.test(part))
    ) {
      const unknown = intersections.findIndex(({ part }) => /[\p{Script=Han}]/u.test(part));
      const part = intersections[unknown].part;
      const matched = /^([\u3040-\u30ffー]*)([\p{Script=Han}]+)([\u3040-\u30ffー]*)$/u.exec(part);
      if (!matched) {
        trace("dictionary.fallback", { text, cursor, reason: "汉字片段无法解析" });
        return fallback;
      }
      const before = toKatakana(
        intersections
          .slice(0, unknown)
          .map((item) => item.part)
          .join("") + matched[1],
      );
      const after = toKatakana(
        matched[3] +
          intersections
            .slice(unknown + 1)
            .map((item) => item.part)
            .join(""),
      );
      const kana = toKatakana(reading);
      if (
        !kana.startsWith(before) ||
        !kana.endsWith(after) ||
        before.length + after.length >= kana.length
      ) {
        trace("dictionary.fallback", { text, cursor, reason: "前后假名不匹配" });
        return fallback;
      }
      const unknownReading = kana.slice(before.length, kana.length - after.length);
      pieces = intersections.map(({ part: value }, index) =>
        toRomaji(index === unknown ? matched[1] + unknownReading + matched[3] : value),
      );
      if (pieces.some((value) => !value) || pieces.join("") !== roman) {
        trace("dictionary.fallback", { text, cursor, reason: "汉字读音拼接不一致" });
        return fallback;
      }
    } else {
      if (
        intersections.some(
          ({ index, a, b }) => a !== ranges[index].start || b !== ranges[index].end,
        )
      ) {
        trace("dictionary.fallback", { text, cursor, reason: "词元边界不完整" });
        return fallback;
      }
      pieces = intersections.map(({ index }) =>
        (line.words[index].romanWord ?? "").replace(/\s+/gu, ""),
      );
      if (pieces.some((part) => !part) || pieces.join("").toLowerCase() !== roman.toLowerCase()) {
        trace("dictionary.fallback", { text, cursor, reason: "来源逐字发音不一致" });
        return fallback;
      }
    }
    const separator = needsWordSpace(previousToken, token, text.slice(cursor, start)) ? " " : "";
    intersections.forEach((part, index) => {
      output[part.index] += (index === 0 ? separator : "") + pieces[index];
    });
    hasPronunciation = true;
    cursor = end;
    previousToken = token;
  }
  if (!hasPronunciation || text.slice(cursor).trim()) {
    trace("dictionary.fallback", { text, cursor, reason: "未覆盖整行" });
    return fallback;
  }
  return {
    ...line,
    words: line.words.map((word, index) => ({ ...word, romanWord: output[index] })),
    romanLyric: output.join(""),
    preserveRomanizationSpacing: true,
    generatedPronunciation: { method: "dictionary", alignment: "word" },
  };
}
