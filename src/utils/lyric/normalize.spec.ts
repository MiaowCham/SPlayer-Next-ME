import { expect, it } from "vitest";
import type { LyricLine } from "@shared/types/lyrics";
import { normalizeLyricLines } from "./normalize";

it("修复非零歌词行内异常归零（0/0）的词时间戳，避免主行和背景行被拉回 0:00", () => {
  const lines: LyricLine[] = [
    {
      startTime: 153146,
      endTime: 155143,
      isBG: false,
      isDuet: true,
      translatedLyric: "就和我相聚在",
      romanLyric: "",
      words: [
        { word: "Just ", startTime: 153146, endTime: 153255 },
        { word: "meet ", startTime: 153255, endTime: 153630 },
        { word: "me ", startTime: 153630, endTime: 154041 },
        { word: "at ", startTime: 154041, endTime: 154487 },
        { word: "the", startTime: 0, endTime: 0 },
      ],
    },
    {
      startTime: 153263,
      endTime: 154895,
      isBG: true,
      isDuet: false,
      translatedLyric: "",
      romanLyric: "",
      words: [{ word: "(Uh, uh huh)", startTime: 153263, endTime: 154895 }],
    },
  ];

  normalizeLyricLines(lines);

  expect(lines[0].words[4].startTime).toBe(154487);
  expect(lines[0].words[4].endTime).toBe(155143);
  expect(lines[0].startTime).toBe(153146);
  expect(lines[0].endTime).toBe(155143);
  expect(lines[1].startTime).toBe(153146);
  expect(lines[1].endTime).toBe(155143);
});
