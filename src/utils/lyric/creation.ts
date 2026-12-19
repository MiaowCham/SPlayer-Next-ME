import type { LyricInput, LyricLine } from "@shared/types/lyrics";

/**
 * 去除逐字歌词的行内时间戳，还原连续文本以便匹配声明文案
 * @param raw - 原始歌词文本
 * @returns 清理行内时间标签后的文本
 */
const stripInlineTiming = (raw: string): string =>
  raw
    .replace(/&#(?:10|13|x0?[ad]);/gi, "\n")
    .replace(/\(\d+,\d+(?:,\d+)?\)/g, "")
    .replace(/<\d+,\d+(?:,\d+)?>/g, "")
    .replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?(?:,\d{1,2}:\d{2}(?:[.:]\d{1,3})?)?>/g, "");

const AI_AGENT = "(?:大模型|人工智能|(?<![a-z])AI(?![a-z])|机器)";
const TRANSLATION_NOTICE_RE = new RegExp(
  `(?:以下|本首|本曲)?(?:歌词)?翻译(?:标注)?由[^\\r\\n]{0,32}${AI_AGENT}[^\\r\\n]{0,12}(?:提供|生成|生产|制作|标注|翻译|完成)`,
  "iu",
);
const PRONUNCIATION_NOTICE_RE = new RegExp(
  `(?:以下|本首|本曲)?(?:歌词)?(?:音译|罗马音|发音|注音|拼音|粤拼|转写)(?:歌词|标注)?由[^\\r\\n]{0,32}${AI_AGENT}[^\\r\\n]{0,12}(?:提供|生成|生产|制作|标注|转写|完成)`,
  "iu",
);

/**
 * 读取 TTML、Lyrics Next 附属区段及平台歌词中的自动生成声明
 * @param input - 未过滤制作信息的原始歌词
 * @returns 翻译与发音各自的自动创建标记
 */
export const lyricCreation = (input?: LyricInput | null) => {
  let translation = false;
  let pronunciation = false;
  for (const raw of [input?.content, input?.translation, input?.romaji]) {
    if (!raw) continue;
    const plain = stripInlineTiming(raw);
    if (TRANSLATION_NOTICE_RE.test(plain)) {
      translation = true;
    }
    if (PRONUNCIATION_NOTICE_RE.test(plain)) {
      pronunciation = true;
    }
    if (/automaticallyCreated/i.test(raw)) {
      const tags = raw.replace(/<!--[\s\S]*?-->/g, "");
      for (const match of tags.matchAll(
        /<(?:[\w.-]+:)?(translation|transliteration)\s+[^>]*?\bautomaticallyCreated\s*=\s*["']true["']/gi,
      )) {
        if (match[1].toLowerCase() === "translation") translation = true;
        else pronunciation = true;
      }
    }
    if (!raw.includes("autoCreated")) continue;
    let section = "";
    for (const line of raw.split(/\r?\n/)) {
      const text = line.trim();
      if (!text || /^\[\s*lang\s*:/.test(text)) continue;
      if (/^\[\s*autoCreated\s*\]$/.test(text)) {
        if (section === "translate") translation = true;
        if (section === "transliteration") pronunciation = true;
      }
      section = /^\[\s*(translate|transliteration)\s*:/.exec(text)?.[1] ?? "";
    }
  }
  return { translation, pronunciation };
};

/**
 * 结合实际逐词对齐结果和源文件声明生成管理面板标签
 * @param input - 候选歌词
 * @param lines - 该版本解析后的歌词行
 * @returns 翻译和发音标签的本地化键
 */
export const lyricFeatureTags = (input: LyricInput, lines: LyricLine[]) => {
  const auto = lyricCreation(input);
  auto.translation ||= lines.some((line) => line.generatedTranslation);
  auto.pronunciation ||= lines.some((line) => line.generatedPronunciation);
  const tags: string[] = [];
  if (auto.translation || input.translation || lines.some((line) => line.translatedLyric)) {
    tags.push(auto.translation ? "autoTranslationTag" : "translationTag");
  }
  if (lines.some((line) => line.words.some((word) => word.romanWord?.trim()))) {
    tags.push(auto.pronunciation ? "autoWordPronunciationTag" : "wordPronunciationTag");
  } else if (auto.pronunciation || input.romaji || lines.some((line) => line.romanLyric)) {
    tags.push(auto.pronunciation ? "autoPronunciationTag" : "pronunciationTag");
  }
  return tags;
};
