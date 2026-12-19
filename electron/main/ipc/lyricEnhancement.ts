import { testTarget } from "@main/services/lyricCompletionProviders";
import { store } from "@main/store";
import { defaultCompletion, type CompletionOptions } from "@shared/lyricCompletion";
import { isDev } from "@main/utils/config";
import { logsDir, lyricLog } from "@main/utils/logger";
import { startLyricTrace, traceRequest, trace } from "../services/lyricTrace";
import { app, ipcMain } from "electron";
import type { LyricDictionaryId, LyricEnhancementRequest } from "@shared/types/lyricEnhancement";
import { completeVersion, clearCompletions } from "@main/services/lyricCompletion";
import {
  cancelLyricDictionaryDownload,
  downloadLyricDictionaryItem,
  getLyricDictionaryListStatus,
  removeLyricDictionaryItem,
} from "@main/services/lyricDictionaries";

const VALID_DICT_IDS = new Set<LyricDictionaryId>(["ja", "zh-pinyin", "yue-jyutping", "ko", "ru"]);

/** 注册歌词展示增强与离线词典管理接口 */
export const registerLyricEnhancementIpc = (): void => {
  app.on("before-quit", () => {
    cancelLyricDictionaryDownload();
  });
  if (isDev) {
    startLyricTrace(logsDir);
    lyricLog.info("补全诊断已开启", logsDir, "lyric-completion.jsonl");
    ipcMain.on("lyricEnhancement:trace", (_, stage: string, data: unknown) =>
      trace("ui." + stage, data),
    );
  }
  ipcMain.handle("lyricEnhancement:enhance", (_event, request: LyricEnhancementRequest) =>
    traceRequest(async () => {
      trace("request", request);
      try {
        const result = await completeVersion(request);
        trace("result", result);
        return result;
      } catch (error) {
        trace("failure", error);
        throw error;
      }
    }),
  );
  ipcMain.handle(
    "lyricEnhancement:testTarget",
    async (_, provider: CompletionOptions["provider"], target: string, draftKey?: string) => {
      if (
        !["google", "deepl", "deeplPublic"].includes(provider) ||
        typeof target !== "string" ||
        !target.trim() ||
        target.length > 64
      )
        return "invalid";
      return testTarget(provider, target.trim(), {
        ...defaultCompletion,
        ...store.get("lyric.completion"),
        provider,
        ...(provider === "deepl" && typeof draftKey === "string"
          ? { deeplKey: draftKey.trim() }
          : {}),
      });
    },
  );
  ipcMain.handle("lyricEnhancement:dictionaryStatus", getLyricDictionaryListStatus);
  ipcMain.handle("lyricEnhancement:downloadDictionary", (_event, id: LyricDictionaryId) => {
    if (!VALID_DICT_IDS.has(id)) throw new Error("无效的词典标识");
    return downloadLyricDictionaryItem(id);
  });
  ipcMain.handle("lyricEnhancement:cancelDictionaryDownload", () => {
    cancelLyricDictionaryDownload();
    return getLyricDictionaryListStatus();
  });
  ipcMain.handle("lyricEnhancement:removeDictionary", (_event, id: LyricDictionaryId) => {
    if (!VALID_DICT_IDS.has(id)) throw new Error("无效的词典标识");
    return removeLyricDictionaryItem(id);
  });
  ipcMain.handle("lyricEnhancement:clearCache", clearCompletions);
};
