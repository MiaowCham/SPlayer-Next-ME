import type { LyricLine } from "@shared/types/lyrics";

/** 可下载韩语发音词典结构 */
export interface KoreanReadingDict {
  onset: string[];
  vowel: string[];
  final: string[];
  linked: string[];
  remain: string[];
  aspirated: Record<string, string>;
  nasal: Record<string, string>;
  readings: Record<string, string>;
}

/** 整词内应用连音、腭化、送气、鼻音及流音同化，保留每个音节的位置 */
function readWord(text: string, dict: KoreanReadingDict): string[] {
  const exact = dict.readings[text];
  if (exact) return exact.split(" ");
  const units = Array.from(text, (c) => {
    const n = c.charCodeAt(0) - 0xac00;
    const tail = n % 28;
    return {
      start: dict.onset[Math.floor(n / 588)],
      middle: dict.vowel[Math.floor(n / 28) % 21],
      end: dict.final[tail],
      tail,
    };
  });
  for (let i = 1; i < units.length; i++) {
    const a = units[i - 1],
      b = units[i];
    if (!a.tail) continue;
    if (!b.start) {
      const next = dict.linked[a.tail];
      a.end = dict.remain[a.tail];
      b.start =
        b.middle === "i" && next === "d" ? "j" : b.middle === "i" && next === "t" ? "ch" : next;
      if (a.tail === 15) {
        a.end = "";
        b.start = "r";
      }
    } else if ([6, 15, 27].includes(a.tail) && dict.aspirated[b.start]) {
      a.end = dict.remain[a.tail];
      b.start = dict.aspirated[b.start];
    } else if (b.start === "h" && ["k", "t", "p"].includes(a.end)) {
      b.start = [22, 23].includes(a.tail) || (a.tail === 7 && b.middle === "i") ? "ch" : a.end;
      a.end = dict.remain[a.tail];
    }
    if (
      ((a.end === "n" || a.end === "l") && b.start === "r") ||
      (a.end === "l" && b.start === "n")
    ) {
      a.end = "l";
      b.start = "l";
    } else if (b.start === "r" && a.end) b.start = "n";
    if (b.start === "n" || b.start === "m") a.end = dict.nasal[a.end] ?? a.end;
  }
  return units.map((u) => u.start + u.middle + u.end);
}

/**
 * 跨时间片按完整韩文词推导发音，再按字符所属时间片还原，不改原文与时间
 * @param line - 原始歌词行
 * @param dict - 已下载的韩语发音词典
 * @returns 带韩语罗马音的歌词行副本
 */
export function koreanReading(line: LyricLine, dict: KoreanReadingDict): LyricLine {
  const source = line.words.map((w) => w.word.normalize("NFC"));
  const text = source.join("");
  if (!/[가-힣]/u.test(text)) return line;
  const syllables = text
    .split(/([가-힣]+)/u)
    .flatMap((part, i) => (i % 2 ? readWord(part, dict) : Array.from(part)));
  const timed = !line.isLineLyric && source.length > 1;
  let offset = 0;
  const words = line.words.map((w, i) => {
    const start = offset;
    offset += Array.from(source[i]).length;
    return { ...w, romanWord: timed ? syllables.slice(start, offset).join("") : "" };
  });
  return {
    ...line,
    words,
    romanLyric: syllables.join(""),
    preserveRomanizationSpacing: true,
    generatedPronunciation: { method: "dictionary", alignment: timed ? "word" : "line" },
  };
}
