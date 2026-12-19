import { expect, it } from "vitest";
import { lyricCreation, lyricFeatureTags } from "./creation";
import { parseLyric } from "./parse";

it("区分 TTML 翻译、发音和显式关闭的自动创建标记", () => {
  const content = `<i:translation automaticallyCreated='false'/>
    <i:transliteration xml:lang="ja-Latn" automaticallyCreated="true"/>
    <!-- <translation automaticallyCreated="true"/> -->`;
  expect(lyricCreation({ content })).toEqual({ translation: false, pronunciation: true });
});

it("识别 QM 翻译声明和 LRCN 2.4 附属区段", () => {
  expect(
    lyricFeatureTags(
      {
        content: "[transliteration: format@LRCN Trans]\n[autoCreated]",
        translation: "[00:00]以下歌词翻译由文曲大模型提供",
      },
      [],
    ),
  ).toEqual(["autoTranslationTag", "autoPronunciationTag"]);
});

it("按 LRCN 3.0 区段识别逐字发音，原文标记不影响附属轨", () => {
  const content = `[Lyrics Next]
[version:3.0]
[lyrics: format@LRCN]
[00:00,00:02,L1]<00:00,00:01>你<00:01,00:02>好
[translate: format@LRCN Trans]
[lang:en]
[autoCreated]
[00:00,L1]Hello
[transliteration: format@LRCN Trans]
[lang:zh-Latn]
[00:00,L1]<00:00,00:01>ni <00:01,00:02>hao`;
  const lines = parseLyric({ content }, "lrcn");
  expect(lyricFeatureTags({ content }, lines)).toEqual([
    "autoTranslationTag",
    "wordPronunciationTag",
  ]);
  const auto = content.replace("[lang:zh-Latn]", "[lang:zh-Latn]\n[autoCreated]");
  expect(lyricFeatureTags({ content: auto }, lines)).toEqual([
    "autoTranslationTag",
    "autoWordPronunciationTag",
  ]);
});

it("识别 QRC 逐字时间戳内的 AI 音译声明并生成对应标签", () => {
  const romaji = `<?xml version="1.0" encoding="utf-8"?>
<QrcInfos>
<LyricInfo LyricCount="1">
<Lyric_1 LyricType="1" LyricContent="[ti:乐园游梦记]
[0,858]以(0,66)下(66,66)音(132,66)译(198,66)标(264,66)注(330,66)由(396,66)A(462,66)I(528,66)工(594,66)具(660,66)生(726,66)产(792,66)
[1885,712] (2447,150)"/>
</LyricInfo>
</QrcInfos>`;
  expect(lyricCreation({ content: "", romaji })).toEqual({
    translation: false,
    pronunciation: true,
  });
  expect(lyricFeatureTags({ content: "", romaji }, [])).toEqual(["autoPronunciationTag"]);
  expect(
    lyricFeatureTags({ content: "", romaji }, [
      {
        startTime: 0,
        endTime: 1000,
        isBG: false,
        isDuet: false,
        translatedLyric: "",
        romanLyric: "ni hao",
        words: [{ word: "你", startTime: 0, endTime: 500, romanWord: "ni" }],
      },
    ]),
  ).toEqual(["autoWordPronunciationTag"]);
});

it("识别 KRC 和 LNT 逐字时间戳内的 AI 翻译与发音声明", () => {
  const krc =
    "[0,1000]<0,50,0>以<50,50,0>下<100,50,0>音<150,50,0>译<200,50,0>由<250,50,0>人<300,50,0>工<350,50,0>智<400,50,0>能<450,50,0>生<500,50,0>成";
  const lnt =
    "[00:00.000,L1]<00:00.000,00:00.100>本曲翻译<00:00.100,00:00.200>由大模型<00:00.200,00:00.300>完成";
  expect(lyricCreation({ content: "", romaji: krc })).toEqual({
    translation: false,
    pronunciation: true,
  });
  expect(lyricCreation({ content: "", translation: lnt })).toEqual({
    translation: true,
    pronunciation: false,
  });
  expect(
    lyricCreation({
      content: "",
      romaji:
        "[0,1000]以(0,50)下(50,50)发(100,50)音(150,50)由(200,50)机(250,50)器(300,50)标(350,50)注&#10;[1000,2000]正(0,50)文(50,50)",
    }),
  ).toEqual({ translation: false, pronunciation: true });
});

it("避免普通英文词或无关歌词误判为 AI 声明", () => {
  expect(
    lyricCreation({
      content: "I said in the rain, pain remains",
      romaji: "音译由人工校对完成，said rain",
      translation: "以下翻译由字幕组提供，train daily",
    }),
  ).toEqual({ translation: false, pronunciation: false });
});
