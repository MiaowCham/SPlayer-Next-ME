/**
 * 歌词简繁中文转换（基于 OpenCC）
 */

import type { LyricLine, LyricWord } from "@shared/types/lyrics";
import type { CjkTransformMode } from "@shared/types/opencc";
import type { ChineseScriptPreference } from "@/types/settings";
import { isConfirmedChineseText } from "./language";

const HAN_RE = /\p{Script=Han}/u;
const NON_CHINESE_SCRIPT_RE = /[ぁ-ヺ가-힣]/u;

/** 归一化用于比较正文字形与翻译是否仅存在简繁差异 */
const comparableChineseText = (text: string): string =>
  text.toLowerCase().replace(/[\s\p{P}]+/gu, "");

/** 判断歌词行是否同时包含非日韩正文汉字与汉字翻译，适合做简繁去重检测 */
const hasChinesePairCandidate = (line: LyricLine): boolean => {
  if (line.language === "ja" || line.language === "ko") return false;
  const mainText = line.words.map((word) => word.word).join("");
  const transText = line.translatedLyric;
  if (!mainText || !transText) return false;
  return (
    HAN_RE.test(mainText) &&
    HAN_RE.test(transText) &&
    !NON_CHINESE_SCRIPT_RE.test(mainText) &&
    !NON_CHINESE_SCRIPT_RE.test(transText)
  );
};

/** 字符数一致时按原词片切分目标文本，保留逐词时间轴与附加字段 */
const sliceTextToWords = (words: LyricWord[], text: string): LyricWord[] | null => {
  const chars = Array.from(text);
  const total = words.reduce((sum, word) => sum + Array.from(word.word).length, 0);
  if (chars.length !== total) return null;
  let offset = 0;
  return words.map((word) => {
    const length = Array.from(word.word).length;
    const nextWord = chars.slice(offset, offset + length).join("");
    offset += length;
    return { ...word, word: nextWord };
  });
};

/**
 * 对歌词行数组应用 OpenCC 简繁转换，并自动选择/隐藏仅简繁不同的冗余翻译
 * @param lines - 原始歌词行数组
 * @param preference - 中文字形偏好
 * @returns 转换后的歌词行数组（深拷贝结构）
 */
export const applyLyricCjkTransform = async (
  lines: LyricLine[],
  preference: ChineseScriptPreference,
): Promise<LyricLine[]> => {
  if (!lines || lines.length === 0) {
    return lines;
  }

  const pairCandidates: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (hasChinesePairCandidate(lines[i])) pairCandidates.push(i);
  }

  if (preference === "default" && pairCandidates.length === 0) {
    return lines;
  }

  if (typeof window === "undefined" || !window.api?.opencc?.convertBatch) {
    return lines;
  }

  try {
    const matchedPairs = new Map<
      number,
      { mainText: string; transText: string; mainS: string; transS: string }
    >();
    if (pairCandidates.length > 0) {
      const pairTexts: string[] = [];
      for (const lineIndex of pairCandidates) {
        const line = lines[lineIndex];
        pairTexts.push(line.words.map((word) => word.word).join(""), line.translatedLyric);
      }
      const simplifiedPairs = await window.api.opencc.convertBatch(pairTexts, "t2s");
      for (let i = 0; i < pairCandidates.length; i++) {
        const lineIndex = pairCandidates[i];
        const mainText = pairTexts[i * 2];
        const transText = pairTexts[i * 2 + 1];
        const mainS = simplifiedPairs[i * 2];
        const transS = simplifiedPairs[i * 2 + 1];
        const comparableMain = comparableChineseText(mainS);
        if (comparableMain && comparableMain === comparableChineseText(transS)) {
          matchedPairs.set(lineIndex, { mainText, transText, mainS, transS });
        }
      }
    }

    if (preference === "default" && matchedPairs.size === 0) {
      return lines;
    }

    // 深拷贝原始结构，避免直接突变可能导致的缓存污染
    const resultLines: LyricLine[] = lines.map((line) => ({
      ...line,
      words: line.words.map((word) => ({
        ...word,
        ruby: word.ruby?.map((ruby) => ({ ...ruby })),
      })),
    }));

    const mode: CjkTransformMode = preference === "simplified" ? "t2s" : "s2t";
    const textsToConvert: string[] = [];
    const textPositions: Array<
      | { type: "translated"; lineIndex: number }
      | { type: "word"; lineIndex: number; wordIndex: number }
    > = [];

    for (let lIdx = 0; lIdx < resultLines.length; lIdx++) {
      const line = resultLines[lIdx];
      const pair = matchedPairs.get(lIdx);

      if (pair) {
        // 正文与翻译仅简繁差异时，隐藏冗余翻译，仅保留按偏好选定的正文
        line.translatedLyric = "";
        if (preference === "simplified" && pair.mainText !== pair.mainS) {
          const sliced =
            pair.transText === pair.transS ? sliceTextToWords(line.words, pair.transText) : null;
          if (sliced) {
            line.words = sliced;
          } else {
            for (let wIdx = 0; wIdx < line.words.length; wIdx++) {
              if (line.words[wIdx].word) {
                textsToConvert.push(line.words[wIdx].word);
                textPositions.push({ type: "word", lineIndex: lIdx, wordIndex: wIdx });
              }
            }
          }
        } else if (preference === "traditional" && pair.mainText === pair.mainS) {
          const sliced =
            pair.transText !== pair.transS ? sliceTextToWords(line.words, pair.transText) : null;
          if (sliced) {
            line.words = sliced;
          } else {
            for (let wIdx = 0; wIdx < line.words.length; wIdx++) {
              if (line.words[wIdx].word) {
                textsToConvert.push(line.words[wIdx].word);
                textPositions.push({ type: "word", lineIndex: lIdx, wordIndex: wIdx });
              }
            }
          }
        }
        continue;
      }

      if (preference === "default") continue;

      // 翻译没有独立语言元数据时，只处理含明确中文证据的内容。
      if (line.translatedLyric && isConfirmedChineseText(line.translatedLyric)) {
        textsToConvert.push(line.translatedLyric);
        textPositions.push({ type: "translated", lineIndex: lIdx });
      }

      // 正文只处理语言识别为中文的行。
      if (line.language === "zh-CN" || line.language === "yue") {
        for (let wIdx = 0; wIdx < line.words.length; wIdx++) {
          const word = line.words[wIdx];
          if (word.word) {
            textsToConvert.push(word.word);
            textPositions.push({ type: "word", lineIndex: lIdx, wordIndex: wIdx });
          }
        }
      }
    }

    if (textsToConvert.length > 0) {
      const convertedTexts = await window.api.opencc.convertBatch(textsToConvert, mode);
      for (let i = 0; i < convertedTexts.length; i++) {
        const pos = textPositions[i];
        const converted = convertedTexts[i];
        if (pos.type === "translated") {
          resultLines[pos.lineIndex].translatedLyric = converted;
        } else {
          resultLines[pos.lineIndex].words[pos.wordIndex].word = converted;
        }
      }
    }

    // 繁简转换后，非日韩行若翻译与正文文字一致（忽略空白与标点），则隐藏冗余翻译。
    if (preference !== "default") {
      for (const line of resultLines) {
        if (!line.translatedLyric || line.language === "ja" || line.language === "ko") continue;
        const mainText = comparableChineseText(line.words.map((word) => word.word).join(""));
        const transText = comparableChineseText(line.translatedLyric);
        if (mainText && transText && mainText === transText) {
          line.translatedLyric = "";
        }
      }
    }

    return resultLines;
  } catch (error) {
    console.error("[OpenCC] 歌词转换失败:", error);
    return lines;
  }
};
