import type { AiModelSaveInput } from "./types/ai";

export const DEEPSEEK_DEFAULTS = {
  name: "DeepSeek",
  baseUrl: "https://api.deepseek.com",
  model: "deepseek-flash",
} as const;

/** 统一表单校验与主进程保存时的空字段处理 */
export function resolveModelFields(input: AiModelSaveInput) {
  const defaults = input.protocol === "deepseek" ? DEEPSEEK_DEFAULTS : undefined;
  return {
    name: input.name?.trim() || defaults?.name || "",
    baseUrl: (input.baseUrl?.trim() || defaults?.baseUrl || "").replace(/\/+$/, ""),
    model: input.model?.trim() || defaults?.model || "",
  };
}
