import type { LyricLine, LyricWord } from "@shared/types/lyrics";

const singleCjk =
  /^[\p{Unified_Ideograph}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]$/u;

/** 仅合并独立单字，组内最短与最长时值之比必须达标，避免逐步漂移 */
export function mergeCjkSyllables(
  lines: LyricLine[],
  match: number,
  forceSpaces = false,
): LyricLine[] {
  const threshold = Number.isFinite(match) ? Math.max(50, Math.min(100, match)) : 70;
  return lines.map((line) => {
    if (line.isLineLyric || line.words.length < 2) return line;
    const source = line.words;
    const words: LyricWord[] = [];
    const preserve =
      !forceSpaces &&
      (line.preserveRomanizationSpacing ?? source.some((w) => /^\s|\s$/u.test(w.romanWord ?? "")));
    for (let i = 0; i < source.length;) {
      const first = source[i];
      let end = i + 1;
      let min = first.endTime - first.startTime;
      let max = min;
      if (singleCjk.test(first.word) && min > 0) {
        while (end < source.length) {
          const next = source[end];
          if (source[end - 1].endTime !== next.startTime || !singleCjk.test(next.word)) break;
          if (!!next.romanWord?.trim() !== !!first.romanWord?.trim()) break;
          const duration = next.endTime - next.startTime;
          min = Math.min(min, duration);
          max = Math.max(max, duration);
          if (!(min * 100 >= max * threshold)) break;
          end++;
        }
      }
      if (end === i + 1) words.push(first);
      else {
        const group = source.slice(i, end);
        const merged = {
          ...first,
          endTime: source[end - 1].endTime,
          word: group.map((w) => w.word).join(""),
        };
        if (first.romanWord?.trim())
          merged.romanWord = group
            .map((w) => (preserve ? w.romanWord : w.romanWord?.trim()))
            .join(preserve ? "" : " ");
        if (group.some((w) => w.ruby)) merged.ruby = group.flatMap((w) => w.ruby ?? []);
        if (group.some((w) => w.obscene)) merged.obscene = true;
        words.push(merged);
      }
      i = end;
    }
    return words.length === source.length ? line : { ...line, words };
  });
}
