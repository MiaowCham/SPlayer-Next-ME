import type { LyricLine } from "@shared/types/lyrics";
import { optimizeJapaneseLine } from "./lyricDictionaryCore";
import { createLyricDictionaryWorker } from "./lyricDictionaryWorker";
import {
  getLyricDictionaryDir,
  isLyricDictionaryInstalled,
  registerJaRemover,
} from "./lyricDictionaries";

const worker = createLyricDictionaryWorker(getLyricDictionaryDir("ja"));
let removing = false;

registerJaRemover(async () => {
  removing = true;
  try {
    await worker.stop();
  } finally {
    removing = false;
  }
});

/**
 * 使用已安装词典优化歌词发音，保留正文与时序
 * @param lines - 原始歌词行
 * @returns 优化后的歌词行
 */
export async function optimizeWithJapaneseDictionary(lines: LyricLine[]): Promise<LyricLine[]> {
  const indexes: number[] = [];
  const texts: string[] = [];
  const japanese =
    lines.filter((l) => l.words.some((w) => /[ぁ-ヺ]/u.test(w.word))).length > lines.length / 2;
  lines.forEach((line, index) => {
    const text = line.words.map((word) => word.word).join("");
    if (
      line.language === "ja" ||
      (line.language !== "ko" &&
        line.language !== "zh-CN" &&
        line.language !== "yue" &&
        !/[\u0400-\u04FF]/u.test(text) &&
        (/[ぁ-ヺ]/u.test(text) || (japanese && /^[\p{Script=Han}\s]+$/u.test(text))))
    ) {
      indexes.push(index);
      texts.push(text);
    }
  });
  if (!texts.length) return lines;
  if (removing || !(await isLyricDictionaryInstalled("ja")) || removing)
    throw new Error("日语离线词典尚未安装");
  const results = await worker.tokenize(texts);
  const output = lines.slice();
  indexes.forEach((index, position) => {
    output[index] = optimizeJapaneseLine(lines[index], { tokenize: () => results[position] }, true);
  });
  return output;
}

export { getLyricDictionaryDir };
