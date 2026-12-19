import type { LyricLine } from "@shared/types/lyrics";

type AmlLyricLine = LyricLine & { __amllSkipWhitespaceSplit?: true };
const cjkSyllablePattern =
  /[\p{Unified_Ideograph}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/**
 * 默认渲染器优先使用逐行音译，缺失时按当前分词策略拼接
 * @param line - 歌词行
 * @param forceSyllableSpacing - 是否强制分隔逐字发音
 * @returns 副行音译
 */
export const resolveDefaultRomanization = (
  line: LyricLine,
  forceSyllableSpacing = false,
): string => {
  if (line.romanLyric.trim()) return line.romanLyric;
  if (!forceSyllableSpacing && line.preserveRomanizationSpacing) {
    return line.words
      .map((word) => word.romanWord ?? "")
      .join("")
      .trim();
  }
  return line.words
    .map((word) => word.romanWord?.trim().replace(/\s+/g, " "))
    .filter((word): word is string => !!word)
    .join(" ");
};

/** 判断行内是否包含可供 AMLL 单词渲染的逐字发音。 */
export const hasWordRomanization = (line: LyricLine): boolean =>
  line.words.some((word) => !!word.romanWord?.trim());

/** 判断歌词行是否包含逐字时间。 */
export const hasWordTiming = (line: LyricLine): boolean => line.words.length > 1;

/** 判断逐行发音能否提升为主歌词。 */
export const canPromoteLinePronunciation = (line: LyricLine, force: boolean): boolean =>
  !!line.romanLyric.trim() && (force || (!hasWordRomanization(line) && !hasWordTiming(line)));

/** 判断是否需要把整首歌词交给渲染器按逐句模式处理。 */
export const shouldForceLinePronunciationMode = (lines: LyricLine[], enabled: boolean): boolean =>
  enabled && lines.some((line) => hasWordTiming(line) && canPromoteLinePronunciation(line, true));

/** AMLL 仅在整首不存在逐字发音时允许强制切换为逐句发音。 */
export const shouldForceAmlLinePronunciationMode = (
  lines: LyricLine[],
  enabled: boolean,
): boolean => !lines.some(hasWordRomanization) && shouldForceLinePronunciationMode(lines, enabled);

/** 将原文折叠为单个逐句词，确保混合歌词也不会触发整首逐字模式。 */
export const collapseToLineLyric = (line: LyricLine): LyricLine => {
  const text = line.words.map((word) => word.word).join("");
  return {
    ...line,
    isLineLyric: true,
    words: text
      ? [
          {
            word: text,
            startTime: line.startTime,
            endTime: line.endTime,
          },
        ]
      : [],
  };
};

/**
 * 按 AMLL 的可见发音优先级生成默认引擎展示副本
 * @param lines - 原始歌词
 * @param forceLinePronunciation - 是否在没有逐词发音时强制逐句提升
 * @param forceSyllableSpacing - 是否强制音节间距
 * @param showWord - 是否允许逐词发音提升
 * @param showLine - 是否允许逐行发音提升
 * @returns 不改写原始数据的展示歌词
 */
export const promoteDefaultPronunciation = (
  lines: LyricLine[],
  forceLinePronunciation: boolean,
  forceSyllableSpacing = false,
  showWord = true,
  showLine = true,
): LyricLine[] => {
  if (showLine && shouldForceAmlLinePronunciationMode(lines, forceLinePronunciation)) {
    return lines.map((line) =>
      canPromoteLinePronunciation(line, true)
        ? promotePronunciation(line, "line")
        : collapseToLineLyric(line),
    );
  }
  return lines.map((line) => {
    if (showWord && hasWordRomanization(line))
      return promotePronunciation(line, "word", forceSyllableSpacing);
    if (showLine && canPromoteLinePronunciation(line, false))
      return promotePronunciation(line, "line");
    return line;
  });
};

/** AMLL 存在逐字发音时不再传递逐行音译，避免两种音译同时显示。 */
export const resolveAmlLineRomanization = (line: LyricLine, enabled: boolean): string =>
  enabled && !hasWordRomanization(line) ? line.romanLyric : "";

/** 根据原歌词音节的书写方式决定发音后是否需要分隔空格。 */
const adaptPronunciationSpacing = (
  value: string,
  original: string,
  nextOriginal: string | undefined,
): string => {
  const pronunciation = value.trim();
  const isCjkSyllable = cjkSyllablePattern.test(original);
  if (isCjkSyllable) {
    return nextOriginal?.trim() ? `${pronunciation} ` : pronunciation;
  }
  // 非 CJK 只复制当前原文音节的边界空格；下一音节会保留自己的前导空格。
  const leading = original.match(/^\s+/u)?.[0] ?? "";
  const trailing = original.match(/\s+$/u)?.[0] ?? "";
  return `${leading}${pronunciation}${trailing}`;
};

const westernPunctuation: Record<string, string> = {
  "、": ",",
  "，": ",",
  "。": ".",
  "．": ".",
  "！": "!",
  "？": "?",
  "；": ";",
  "：": ":",
  "…": "...",
  "（": "(",
  "）": ")",
  "【": "[",
  "】": "]",
  ー: "-",
};

const symbolPattern = /[「」『』（）【】ー]/gu;

/** 按嵌套深度转换日文引号，同一句的多个时间片共用深度 */
const createQuoteConverter = (depth = 0) => {
  return (value: string) =>
    value.replace(/[「」『』]/gu, (mark) => {
      const opening = mark === "「" || mark === "『";
      if (!opening) depth = Math.max(0, depth - 1);
      const quote = depth % 2 ? "'" : '"';
      if (opening) depth++;
      return quote;
    });
};

/** 把原文中的全角排版符号按西文习惯补入逐行发音。 */
const transferOriginalSymbols = (original: string, pronunciation: string): string => {
  let result = pronunciation.normalize("NFKC");
  const quoted = createQuoteConverter()(original);
  const leading = quoted.slice(0, original.match(/^[「『（【]+/u)?.[0].length ?? 0);
  const trailing = quoted.slice(quoted.length - (original.match(/[」』）】]+$/u)?.[0].length ?? 0));
  const prefix = [...leading].map((mark) => westernPunctuation[mark] ?? mark).join("");
  const suffix = [...trailing].map((mark) => westernPunctuation[mark] ?? mark).join("");
  const depth = leading.replace(/[（【]/gu, "").length;
  result = createQuoteConverter(/^[「『]/u.test(result) ? 0 : depth)(result);
  if (prefix && !result.startsWith(prefix)) result = `${prefix}${result}`;
  if (suffix && !result.endsWith(suffix)) result = `${result}${suffix}`;

  const prolongedIndexes = [...original.matchAll(/ー/gu)].map((match) => match.index);
  if (prolongedIndexes.length === 0 || result.includes("-")) return result;
  const tokens = result.split(/(\s+)/u);
  for (const sourceIndex of prolongedIndexes) {
    const contentBefore = [...original.slice(0, sourceIndex).replace(symbolPattern, "")].length;
    let contentCount = 0;
    for (let index = 0; index < tokens.length; index += 2) {
      contentCount += 1;
      if (contentCount >= contentBefore) {
        tokens[index] = `${tokens[index]}-`;
        break;
      }
    }
  }
  return tokens.join("");
};

/** 忽略空白、标点和大小写后提取音节内的字母与数字。 */
const comparableSyllable = (value: string): string =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/** 判断发音是否只是原音节的等价文本。 */
const isSameSyllable = (original: string, pronunciation: string): boolean => {
  const normalizedOriginal = comparableSyllable(original);
  return !!normalizedOriginal && normalizedOriginal === comparableSyllable(pronunciation);
};

const normalizePunctuation = (value: string): string[] => {
  const normalized = value.replace(/…/g, "...");
  const punctuation = normalized.includes("...") ? ["..."] : [];
  return [
    ...punctuation,
    ...[...normalized.replace(/\.{3,}/g, "").matchAll(/[、，,。．.!！?？;；:：]/gu)].map(
      (match) => westernPunctuation[match[0]] ?? match[0],
    ),
  ];
};

/** 原文句末标点在发音和译文都缺失时，以西文形式补到发音中。 */
const appendMissingPunctuation = (
  original: string,
  pronunciation: string,
  translation: string,
): string => {
  const trailing = original.match(/[、，,。．.!！?？;；:：…]+$/u)?.[0] ?? "";
  if (!trailing) return pronunciation;
  const existing = new Set([
    ...normalizePunctuation(pronunciation),
    ...normalizePunctuation(translation),
  ]);
  const missing = normalizePunctuation(trailing).filter((mark) => !existing.has(mark));
  return `${pronunciation}${missing.join("")}`;
};

/**
 * 将发音提升为主歌词，返回独立副本，避免修改播放器持有的解析结果。
 * @param line - 原歌词行
 * @param mode - 逐行或逐字提升方式
 * @param forceSyllableSpacing - 忽略发音手工分隔，CJK 音节间统一补空格
 * @returns 无可用发音时返回原对象，否则返回转换后的副本
 */
export const promotePronunciation = (
  line: LyricLine,
  mode: "line" | "word",
  forceSyllableSpacing = false,
): LyricLine => {
  const originalText = line.words.map((word) => word.word).join("");
  if (!originalText) return line;

  if (mode === "word" && hasWordRomanization(line)) {
    // 只检查本句内的发音分隔；句首、句尾的排版留白不代表音节经过人工分词。
    const romanWords = line.words.map((word) => word.romanWord ?? "").filter((word) => word.trim());
    const preserveSpacing =
      !forceSyllableSpacing &&
      (line.preserveRomanizationSpacing ??
        romanWords.some(
          (word, index) =>
            (index > 0 && /^\s/u.test(word)) ||
            (index < romanWords.length - 1 && /\s$/u.test(word)),
        ));
    const convertQuotes = createQuoteConverter();
    const promoted: AmlLyricLine = {
      ...line,
      language: "und-Latn",
      preserveWordSpacing: true,
      __amllSkipWhitespaceSplit: true,
      words: line.words.map((word, index) => {
        const pronunciation = convertQuotes(
          word.romanWord || (/^[「」『』]+$/u.test(word.word) ? word.word : ""),
        );
        if (
          (preserveSpacing || forceSyllableSpacing) &&
          !word.word.trim() &&
          !pronunciation?.trim()
        ) {
          // TTML 可能把原文词间空格存成独立词元；前词复用原文时也须保留其分隔。
          const previous = line.words[index - 1];
          if (
            previous &&
            (isSameSyllable(previous.word, previous.romanWord ?? "") ||
              (forceSyllableSpacing && !cjkSyllablePattern.test(previous.word)))
          ) {
            return { ...word };
          }
          return { ...word, word: "" };
        }
        if (!pronunciation?.trim()) return { ...word };
        const { ruby: _ruby, ...plainWord } = word;
        // 等价音节始终复用原文，不能被本句其他音节的手工空格覆盖。
        if (isSameSyllable(word.word, pronunciation)) {
          return {
            ...plainWord,
            romanWord: word.word,
          };
        }
        if (preserveSpacing) {
          return { ...plainWord, word: pronunciation, romanWord: word.word };
        }
        const displayedPronunciation = appendMissingPunctuation(
          word.word,
          pronunciation,
          line.translatedLyric,
        );
        return {
          ...plainWord,
          word: adaptPronunciationSpacing(
            displayedPronunciation,
            word.word,
            forceSyllableSpacing
              ? line.words.slice(index + 1).find((next) => next.word.trim())?.word
              : line.words[index + 1]?.word,
          ),
          romanWord: word.word,
        };
      }),
      romanLyric: "",
    };
    return promoted;
  }

  const pronunciation = transferOriginalSymbols(originalText, resolveDefaultRomanization(line));
  if (!pronunciation) return line;
  return {
    ...line,
    language: "und-Latn",
    isLineLyric: true,
    words: [
      {
        word: pronunciation,
        startTime: line.startTime,
        endTime: line.endTime,
      },
    ],
    romanLyric: originalText,
  };
};
