import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { LyricLine } from "@shared/types/lyrics";
import { koreanReading, type KoreanReadingDict } from "./koreanReading";
import { russianReading, type RussianLatinDict } from "./russianReading";

const koDict = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), "resources/lyric-dictionaries/ko-romanization-v1.json"),
    "utf8",
  ),
) as KoreanReadingDict;

const ruDict = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), "resources/lyric-dictionaries/ru-latin-v1.json"),
    "utf8",
  ),
) as RussianLatinDict;

const createLine = (words: string[], options: Partial<LyricLine> = {}): LyricLine => ({
  startTime: 0,
  endTime: 2000,
  isBG: false,
  isDuet: false,
  translatedLyric: "",
  romanLyric: "",
  words: words.map((word, index) => ({
    word,
    startTime: index * 200,
    endTime: (index + 1) * 200,
  })),
  ...options,
});

describe("koreanReading 与 russianReading 离线词典", () => {
  it("韩语词典支持不规则词和连音规则并保持逐词对齐", () => {
    const line = createLine(["좋", "아", " ", "꽃", "잎"]);
    const result = koreanReading(line, koDict);
    assert.equal(result.romanLyric, "joa kkonnip");
    assert.equal(result.words[0].romanWord, "jo");
    assert.equal(result.words[1].romanWord, "a");
    assert.equal(result.words[3].romanWord, "kkon");
    assert.equal(result.words[4].romanWord, "nip");
    assert.deepEqual(result.generatedPronunciation, { method: "dictionary", alignment: "word" });
  });

  it("俄语拉丁化词典支持西里尔转写、腭化元音、常见口语词与大小写保留", () => {
    const line = createLine(["Привет, ", "что ", "это?"], { isLineLyric: false });
    const result = russianReading(line, ruDict);
    assert.equal(result.romanLyric, "Privet, shto eto?");
    assert.equal(result.words[0].romanWord, "Privet, ");
    assert.equal(result.words[1].romanWord, "shto ");
    assert.equal(result.words[2].romanWord, "eto?");

    const iotated = createLine(["Я люблю тебя"]);
    assert.equal(russianReading(iotated, ruDict).romanLyric, "Ya lyublyu tebya");

    const genitive = createLine(["его", " ", "нового"]);
    assert.equal(russianReading(genitive, ruDict).romanLyric, "yevo novovo");
  });
});
