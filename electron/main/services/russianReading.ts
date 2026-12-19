import type { LyricLine } from "@shared/types/lyrics";

export interface RussianLatinDict {
  base: Record<string, string>;
  iotated: Record<string, string>;
  vowels: string;
  wordOverrides: Record<string, string>;
}

const CYRILLIC_RE = /[\u0400-\u04FF]/u;
const CYRILLIC_WORD_RE = /([\u0400-\u04FF]+)/gu;

/** 按原词大小写调整转写结果的字母大小写 */
function matchCase(source: string, target: string, allCaps = false): string {
  if (!target) return "";
  if (allCaps) return target.toUpperCase();
  if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return target[0].toUpperCase() + target.slice(1);
  }
  return target;
}

/** 将单个西里尔词按逐字符映射回数组，保留每个原字符的位置以便逐词时间片对齐 */
function transliterateWord(word: string, dict: RussianLatinDict): string[] {
  const lower = word.toLowerCase();
  const chars = Array.from(word);
  const allCaps = chars.length > 1 && word.toUpperCase() === word && lower !== word;
  const override = dict.wordOverrides[lower];
  if (override && Array.from(lower).length === Array.from(override).length) {
    return Array.from(override, (c, i) => matchCase(word[i], c, allCaps));
  }
  const vowels = new Set(Array.from(dict.vowels));
  const out = chars.map((ch, i) => {
    const low = ch.toLowerCase();
    const prev = i > 0 ? chars[i - 1].toLowerCase() : "";
    const afterBoundary = i === 0 || vowels.has(prev) || prev === "ъ" || prev === "ь";
    let mapped = afterBoundary && dict.iotated[low] ? dict.iotated[low] : dict.base[low];
    if (mapped === undefined) return ch;
    // 处理常见俄语生格词尾 -ого / -его 的口语读法 -ovo / -yevo
    if (low === "г") {
      const next = chars[i + 1]?.toLowerCase() ?? "";
      const prevTwo = chars[i - 2]?.toLowerCase() ?? "";
      if (
        (prev === "о" || prev === "е") &&
        next === "о" &&
        i + 2 === chars.length &&
        (chars.length >= 4 || (prev === "е" && prevTwo === ""))
      ) {
        mapped = "v";
      }
    }
    return matchCase(ch, mapped, allCaps);
  });
  if (override && chars.length > 0) {
    // 若覆盖词长度与原词不同，保留完整读法并放在首字符位置避免丢字
    return [
      matchCase(word, override, allCaps),
      ...Array.from({ length: chars.length - 1 }, () => ""),
    ];
  }
  return out;
}

/**
 * 将俄语西里尔字母歌词转换为拉丁化写法，支持逐行与逐词时间片对齐
 * @param line - 原始歌词行
 * @param dict - 俄语拉丁化字典
 * @returns 带拉丁化发音的歌词行副本
 */
export function russianReading(line: LyricLine, dict: RussianLatinDict): LyricLine {
  const source = line.words.map((w) => w.word.normalize("NFC"));
  const text = source.join("");
  if (!CYRILLIC_RE.test(text)) return line;
  const parts = text
    .split(CYRILLIC_WORD_RE)
    .flatMap((segment, index) =>
      index % 2 ? transliterateWord(segment, dict) : Array.from(segment),
    );
  const timed = !line.isLineLyric && source.length > 1;
  let offset = 0;
  const words = line.words.map((w, i) => {
    const start = offset;
    offset += Array.from(source[i]).length;
    if (!timed) return { ...w, romanWord: "" };
    const roman = parts.slice(start, offset).join("");
    return {
      ...w,
      romanWord: roman || (CYRILLIC_RE.test(source[i]) ? "\u200B" : ""),
    };
  });
  return {
    ...line,
    words,
    romanLyric: parts.join(""),
    preserveRomanizationSpacing: true,
    generatedPronunciation: { method: "dictionary", alignment: timed ? "word" : "line" },
  };
}
