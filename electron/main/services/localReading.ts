import type { LyricLine } from "@shared/types/lyrics";
import { koreanReading } from "./koreanReading";
import { russianReading } from "./russianReading";
import {
  loadKoreanDict,
  loadPinyinPro,
  loadRussianDict,
  loadToJyutping,
} from "./lyricDictionaries";

const han = /\p{Script=Han}/u;
const kana = /[ぁ-ヺ]/u;
const hangul = /[가-힣]/u;
const cyrillic = /[\u0400-\u04FF]/u;

/** 优先识别明确标签和版本说明，再依据粤语虚词和口语特征判断 */
export function detectChineseReading(lines: LyricLine[], title: string): "pinyin" | "jyutping" {
  if (
    /粵語|粤语|广东话|廣東話|粤版|粵版|[（(【[]\s*[粵粤]\s*[）)】\]]|cantonese|\bcantopop\b/i.test(
      title,
    ) ||
    lines.some((l) => l.language === "yue")
  )
    return "jyutping";
  if (/国语|國語|普通话|普通話|mandarin/i.test(title)) return "pinyin";
  const text = lines.map((l) => l.words.map((w) => w.word).join("")).join("\n");
  if (/(?:粤语|粵語|廣東話|广东话|Cantonese)\s*(?:版|版本|Version)/iu.test(text)) return "jyutping";
  const cues = text.match(
    /[嘅佢哋喺啲咗冇咁乜嘢畀嗰噉嚟唔攞睇揾搵]|我係|你係|真係|點解|点解|邊個|边个|鍾意|唔該|而家|有冇/gu,
  );
  return (cues?.length ?? 0) >= 2 || /唔係|我哋|佢哋|乜嘢|[粤粵][语語]版/u.test(text)
    ? "jyutping"
    : "pinyin";
}

/** 整句消歧后按原字符归回时间片，保留标点和非汉字片段 */
function applyChineseSyllables(
  line: LyricLine,
  text: string,
  syllables: string[],
  jyut: boolean,
): LyricLine {
  const chars = Array.from(text);
  if (chars.length !== syllables.length || syllables.every((s, i) => s === chars[i])) return line;
  const parts = syllables.map((s, i) =>
    i &&
    /[^\s\p{P}]/u.test(chars[i - 1]) &&
    /[^\s\p{P}]/u.test(chars[i]) &&
    (han.test(chars[i - 1]) || han.test(chars[i]))
      ? " " + s
      : s,
  );
  let offset = 0;
  const timed = !line.isLineLyric && line.words.length > 1;
  const words = line.words.map((w) => {
    const start = offset;
    offset += Array.from(w.word).length;
    return { ...w, romanWord: timed ? parts.slice(start, offset).join("") : "" };
  });
  return {
    ...line,
    words,
    romanLyric: parts.join("").trim(),
    language: jyut ? "yue" : "zh-CN",
    preserveRomanizationSpacing: true,
    generatedPronunciation: { method: "dictionary", alignment: timed ? "word" : "line" },
  };
}

/** 混合语种逐行分派，按需加载已下载的离线词典，日语曲目中的纯汉字行留给日语分词器 */
export async function localReadings(
  lines: LyricLine[],
  reading: "pinyin" | "jyutping",
  forced: boolean,
): Promise<{ lines: LyricLine[]; warnings: string[] }> {
  const texts = lines.map((l) => l.words.map((w) => w.word).join(""));
  const japanese = texts.filter((t) => kana.test(t)).length > lines.length / 2;
  const needKo = lines.some((l, i) => l.language === "ko" || hangul.test(texts[i]));
  const needRu = lines.some((_l, i) => cyrillic.test(texts[i]));
  const needZh = lines.some(
    (l, i) =>
      l.language !== "ja" &&
      !kana.test(texts[i]) &&
      l.language !== "ko" &&
      !hangul.test(texts[i]) &&
      !cyrillic.test(texts[i]) &&
      han.test(texts[i]) &&
      (forced || !japanese || l.language === "zh-CN" || l.language === "yue"),
  );
  const warnings = new Set<string>();
  const [pinyinMod, jyutMod, koDict, ruDict] = await Promise.all([
    needZh && reading === "pinyin" ? loadPinyinPro() : null,
    needZh && reading === "jyutping" ? loadToJyutping() : null,
    needKo ? loadKoreanDict() : null,
    needRu ? loadRussianDict() : null,
  ]);
  if (needZh && reading === "pinyin" && !pinyinMod) warnings.add("汉语拼音离线词典尚未安装");
  if (needZh && reading === "jyutping" && !jyutMod) warnings.add("粤拼离线词典尚未安装");
  if (needKo && !koDict) warnings.add("韩语离线词典尚未安装");
  if (needRu && !ruDict) warnings.add("俄语离线词典尚未安装");

  const output = lines.map((line, i) => {
    const text = texts[i];
    if (line.language === "ja" || kana.test(text)) return line;
    if (line.language === "ko" || hangul.test(text)) {
      return koDict ? koreanReading(line, koDict) : line;
    }
    if (cyrillic.test(text)) {
      return ruDict ? russianReading(line, ruDict) : line;
    }
    if (
      !han.test(text) ||
      (!forced && japanese && line.language !== "zh-CN" && line.language !== "yue")
    ) {
      return line;
    }
    if (reading === "jyutping") {
      if (!jyutMod) return line;
      const syllables = jyutMod
        .getJyutpingList(text)
        .map(([c, read]) => read?.replace(/[1-9]$/u, "") ?? c);
      return applyChineseSyllables(line, text, syllables, true);
    }
    if (!pinyinMod) return line;
    const syllables = pinyinMod.pinyin(text, {
      type: "array",
      nonZh: "spaced",
      toneType: "none",
    });
    return applyChineseSyllables(line, text, syllables, false);
  });
  return { lines: output, warnings: [...warnings] };
}
