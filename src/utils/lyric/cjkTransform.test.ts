import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import type { LyricLine } from "@shared/types/lyrics";
import { applyLyricCjkTransform } from "./cjkTransform";

type OpenccWindow = {
  api?: {
    opencc?: {
      convertBatch: (texts: string[], mode: string) => Promise<string[]>;
    };
  };
};

const globalWindow = globalThis as unknown as { window?: OpenccWindow };

const createLine = (content: string, options: Partial<LyricLine> = {}): LyricLine => ({
  language: "zh-CN",
  words: [{ word: content, startTime: 0, endTime: 1000 }],
  translatedLyric: "",
  romanLyric: "",
  startTime: 0,
  endTime: 1000,
  isBG: false,
  isDuet: false,
  ...options,
});

afterEach(() => {
  delete globalWindow.window;
});

describe("applyLyricCjkTransform", () => {
  it("只转换确认是中文的正文和翻译，保留日文与发音", async () => {
    const calls: Array<{ texts: string[]; mode: string }> = [];
    globalWindow.window = {
      api: {
        opencc: {
          convertBatch: async (texts, mode) => {
            calls.push({ texts, mode });
            return texts.map((text) => text.replaceAll("爱", "愛").replaceAll("欢", "歡"));
          },
        },
      },
    };
    const lines = [
      createLine("我爱你", {
        translatedLyric: "我喜欢你",
        romanLyric: "wǒ ài nǐ",
        words: [
          {
            word: "我爱你",
            startTime: 0,
            endTime: 1000,
            romanWord: "wǒ ài nǐ",
            ruby: [{ word: "あい", startTime: 0, endTime: 1000 }],
          },
        ],
      }),
      createLine("愛", {
        language: "ja",
        translatedLyric: "君が好き",
        romanLyric: "ai",
        words: [
          {
            word: "愛",
            startTime: 0,
            endTime: 1000,
            ruby: [{ word: "あい", startTime: 0, endTime: 1000 }],
          },
        ],
      }),
      createLine("未来", { language: "und-Hani" }),
    ];

    const result = await applyLyricCjkTransform(lines, "traditional");

    assert.deepEqual(calls, [
      { texts: ["我爱你", "我喜欢你"], mode: "t2s" },
      { texts: ["我喜欢你", "我爱你"], mode: "s2t" },
    ]);
    assert.equal(result[0].words[0].word, "我愛你");
    assert.equal(result[0].translatedLyric, "我喜歡你");
    assert.equal(result[0].words[0].ruby?.[0].word, "あい");
    assert.equal(result[0].words[0].romanWord, "wǒ ài nǐ");
    assert.equal(result[0].romanLyric, "wǒ ài nǐ");
    assert.equal(result[1].words[0].word, "愛");
    assert.equal(result[1].translatedLyric, "君が好き");
    assert.equal(result[1].words[0].ruby?.[0].word, "あい");
    assert.equal(result[2].words[0].word, "未来");
  });

  it("偏好简体使用 t2s，默认偏好不调用 OpenCC", async () => {
    const calls: Array<{ texts: string[]; mode: string }> = [];
    globalWindow.window = {
      api: {
        opencc: {
          convertBatch: async (texts, mode) => {
            calls.push({ texts, mode });
            return texts.map((text) => text.replaceAll("愛", "爱"));
          },
        },
      },
    };
    const lines = [createLine("我愛你")];

    const simplified = await applyLyricCjkTransform(lines, "simplified");
    const unchanged = await applyLyricCjkTransform(lines, "default");

    assert.deepEqual(calls, [{ texts: ["我愛你"], mode: "t2s" }]);
    assert.equal(simplified[0].words[0].word, "我爱你");
    assert.strictEqual(unchanged, lines);
  });

  it("启用繁简偏好时，与正文仅繁简之差的翻译被隐藏", async () => {
    globalWindow.window = {
      api: {
        opencc: {
          convertBatch: async (texts) => texts.map((text) => text.replaceAll("愛", "爱")),
        },
      },
    };
    // 正文（简体）+ 翻译（繁体，仅繁简之差）→ 转换后一致 → 隐藏翻译
    const lines = [
      createLine("我爱你", { translatedLyric: "我愛你" }),
      createLine("你好", { translatedLyric: "Hello" }), // 内容不同，保留
    ];

    const result = await applyLyricCjkTransform(lines, "simplified");

    assert.equal(result[0].translatedLyric, "");
    assert.equal(result[0].words[0].word, "我爱你");
    assert.equal(result[1].translatedLyric, "Hello");
  });

  it("简繁互配时按偏好自动选用正文并隐藏对应翻译（含默认偏好与纯汉字行）", async () => {
    const mockConvert = async (texts: string[], mode: string) =>
      texts.map((text) =>
        mode === "t2s"
          ? text.replaceAll("愛", "爱").replaceAll("時", "时").replaceAll("間", "间")
          : text.replaceAll("爱", "愛").replaceAll("时", "時").replaceAll("间", "間"),
      );
    globalWindow.window = { api: { opencc: { convertBatch: mockConvert } } };

    const tradMainSimpTrans = [
      createLine("我愛你", {
        translatedLyric: "我爱你",
        words: [
          { word: "我", startTime: 0, endTime: 300 },
          { word: "愛", startTime: 300, endTime: 600 },
          { word: "你", startTime: 600, endTime: 1000 },
        ],
      }),
    ];
    const pickedSimp = await applyLyricCjkTransform(tradMainSimpTrans, "simplified");
    assert.equal(pickedSimp[0].words.map((w) => w.word).join(""), "我爱你");
    assert.equal(pickedSimp[0].words[1].startTime, 300);
    assert.equal(pickedSimp[0].translatedLyric, "");

    const pickedTrad = await applyLyricCjkTransform(tradMainSimpTrans, "traditional");
    assert.equal(pickedTrad[0].words.map((w) => w.word).join(""), "我愛你");
    assert.equal(pickedTrad[0].translatedLyric, "");

    const pickedDefault = await applyLyricCjkTransform(tradMainSimpTrans, "default");
    assert.equal(pickedDefault[0].words.map((w) => w.word).join(""), "我愛你");
    assert.equal(pickedDefault[0].translatedLyric, "");

    const simpMainTradTrans = [createLine("我爱你", { translatedLyric: "我愛你" })];
    const simpToTrad = await applyLyricCjkTransform(simpMainTradTrans, "traditional");
    assert.equal(simpToTrad[0].words[0].word, "我愛你");
    assert.equal(simpToTrad[0].translatedLyric, "");

    const simpDefault = await applyLyricCjkTransform(simpMainTradTrans, "default");
    assert.equal(simpDefault[0].words[0].word, "我爱你");
    assert.equal(simpDefault[0].translatedLyric, "");

    const undHaniPair = [
      createLine("時間", { language: "und-Hani", translatedLyric: "时间" }),
      createLine("未来", { language: "ja", translatedLyric: "未来" }),
    ];
    const mixed = await applyLyricCjkTransform(undHaniPair, "simplified");
    assert.equal(mixed[0].words[0].word, "时间");
    assert.equal(mixed[0].translatedLyric, "");
    assert.equal(mixed[1].translatedLyric, "未来");
  });
});
