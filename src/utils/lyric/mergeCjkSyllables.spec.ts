import { expect, it } from "vitest";
import type { LyricLine } from "@shared/types/lyrics";
import { mergeCjkSyllables } from "./mergeCjkSyllables";

/** 按给定时值构造独立汉字 */
function example(durations: number[]): LyricLine {
  let start = 123;
  return {
    words: durations.map((duration, i) => {
      const startTime = start;
      start += duration;
      return { word: "一二三"[i], startTime, endTime: start, romanWord: ["yi", "er", "san"][i] };
    }),
    startTime: 123,
    endTime: start,
    isBG: false,
    isDuet: false,
    romanLyric: "",
    translatedLyric: "",
  };
}
it("只合并无缝连续的独立字符，保留原始发音和时间", () => {
  const line = example([222, 222, 222]);
  expect(mergeCjkSyllables([line], 100)[0].words).toEqual([
    { word: "一二三", startTime: 123, endTime: 789, romanWord: "yi er san" },
  ]);
  expect(line.words).toHaveLength(3);
  line.words[1].endTime = 543;
  expect(mergeCjkSyllables([line], 70)[0].words.map((w) => w.word)).toEqual(["一二", "三"]);
});
it("以组内极值限制漂移并排除非 CJK 词元", () => {
  const line = example([100, 80, 64]);
  expect(mergeCjkSyllables([line], 80)[0].words.map((w) => w.word)).toEqual(["一二", "三"]);
  expect(mergeCjkSyllables([line], 50)[0].words).toHaveLength(1);
  line.words[1].word = "a";
  expect(mergeCjkSyllables([line], 50)[0]).toBe(line);
});
