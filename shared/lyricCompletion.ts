export const defaultCompletion = {
  translationEnabled: false,
  translationAuto: false,
  pronunciationEnabled: false,
  pronunciationAuto: false,
  provider: "google" as "llm" | "google" | "baidu" | "deeplPublic" | "deepl",
  target: "",
  baiduAppId: "",
  baiduKey: "",
  deeplKey: "",
  pronunciationMode: "dictionary" as "dictionary" | "hybrid" | "llm",
};
export type CompletionOptions = typeof defaultCompletion;
export type CompletionKind = "translation" | "pronunciation";
