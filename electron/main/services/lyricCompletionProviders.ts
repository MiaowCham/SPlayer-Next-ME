import { trace } from "./lyricTrace";
import { createHash, randomUUID } from "node:crypto";
import type { CompletionOptions } from "@shared/lyricCompletion";

type TargetStatus = "ok" | "invalid" | "auth" | "network" | "quota" | "failed";

const googleCodes = new Set(
  "ab ace ach af sq alz am ar hy as awa ay az ban bm ba eu btx bts bbc be bem bn bew bho bik bs br bg bua yue ca ceb ny cv co crh hr cs da din dv doi dov nl dz en eo et ee fj fil fi fr fy ff gaa gl lg ka de el gn gu ht cnh ha haw iw hil hi hmn hu hrx is ig ilo id ga it ja jw kn pam kk km cgg rw ktu gom ko kri ku ckb ky lo ltg la lv lij li ln lt lmo luo lb mk mai mak mg ms ml mt mi mr chm min lus mn my nr new ne nso no nus oc or om pag pap ps fa pl pt pa qu rom ro rn ru sm sg sa gd sr st crs shn sn scn szl sd si sk sl so es su sw ss sv tg ta tt te tet th ti ts tn tr tk ak uk ur ug uz vi cy xh yi yo yua zu zh he jv tl".split(
    " ",
  ),
);
const deepLCodes = new Set(
  "ar bg zh cs da nl en et fi fr de el hu id it ja ko lv lt nb pl pt ro ru sk sl es sv tr uk".split(
    " ",
  ),
);

/** 拒绝不支持的代码，避免服务端回退到默认语言 */
function resolveTarget(provider: CompletionOptions["provider"], target: string) {
  const raw = target.trim().replaceAll("_", "-");
  if (!/^[a-z]{2,3}(?:-[a-z]{4})?(?:-[a-z]{2}|-\d{3})?$/i.test(raw)) throw Error("invalid");
  const locale = new Intl.Locale(raw);
  const language = locale.language;
  const traditional = language === "zh" && locale.maximize().script === "Hant";
  if (
    (locale.script && language !== "zh") ||
    (language === "zh" && locale.script && !["Hans", "Hant"].includes(locale.script))
  )
    throw Error("invalid");

  if (locale.region && !["CN", "TW", "HK", "MO", "SG"].includes(locale.region) && language === "zh")
    throw Error("invalid");
  if (
    locale.region &&
    locale.region !== new Intl.Locale(language).maximize().region &&
    !["zh", "en", "pt", "es", "fr", "de"].includes(language)
  )
    throw Error("invalid");
  const variants: Record<string, string[]> = {
    en: ["US", "GB", "CA", "AU", "NZ", "IN", "IE"],
    pt: ["BR", "PT"],
    es: ["ES", "MX", "AR", "US", "419"],
    fr: ["FR", "CA", "BE", "CH"],
    de: ["DE", "CH", "AT"],
  };
  if (locale.region && variants[language] && !variants[language].includes(locale.region))
    throw Error("invalid");
  if (provider === "google" && !googleCodes.has(language)) throw Error("invalid");
  const deepL = language === "no" ? "nb" : language;
  if (provider === "deeplPublic" && !deepLCodes.has(deepL)) throw Error("invalid");
  const target_lang =
    language === "zh"
      ? traditional
        ? "ZH-HANT"
        : "ZH-HANS"
      : ["en-US", "en-GB", "pt-BR", "pt-PT"].includes(locale.baseName)
        ? locale.baseName.toUpperCase()
        : deepL.toUpperCase();
  return { language, traditional, target_lang };
}

/** 用固定短句测试实际翻译，避免发送当前歌曲内容 */
export async function testTarget(
  provider: CompletionOptions["provider"],
  target: string,
  options: CompletionOptions,
): Promise<TargetStatus> {
  try {
    if (provider === "llm") return "failed";
    const { language, traditional } = resolveTarget(provider, target);
    if (provider === "deepl" && !deepLCodes.has(language)) {
      const key = options.deeplKey.trim();
      if (!key) return "auth";
      const host = key.endsWith(":fx") ? "api-free.deepl.com" : "api.deepl.com";
      const entries = await request<{ language: string }[]>(
        "https://" + host + "/v2/languages?type=target",
        undefined,
        key,
      );
      if (!entries.some((entry) => entry.language.split("-")[0].toLowerCase() === language))
        return "invalid";
    }
    const sample = language === "en" ? "今天天气很好。" : "I love listening to music.";
    const [text] = await translateLines([sample], target, { ...options, provider });
    if (!text || text.trim() === sample) return "failed";
    if (language === "zh" && !(traditional ? /[愛歡聽樂]/u : /[爱欢听乐]/u).test(text))
      return "invalid";
    if (language === "en" && !/[a-z]/i.test(text)) return "invalid";
    return "ok";
  } catch (error) {
    if (error instanceof RangeError) return "invalid";
    if (error instanceof Error) {
      if (["TimeoutError", "AbortError"].includes(error.name) || error.message === "network")
        return "network";
      if (/^(invalid|HTTP (400|422)|58001)$/.test(error.message)) return "invalid";
      if (/^(缺少|HTTP (401|403)|52003|54001|58000|90107)/.test(error.message)) return "auth";
      if (/^(HTTP (429|456)|54003|54004|54005)/.test(error.message)) return "quota";
    }
    return "failed";
  }
}

/** 限制外部请求时长，禁止转发凭据或在错误中包含歌词 */
async function request<T>(url: string, body?: string | URLSearchParams, key?: string): Promise<T> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    body,
    headers: {
      ...(typeof body === "string" && { "Content-Type": "application/json" }),
      ...(key && { Authorization: `DeepL-Auth-Key ${key}` }),
    },
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  }).catch(() => {
    throw Error("network");
  });
  trace("provider.http", { host: new URL(url).hostname, status: response.status });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

/** 将单批歌词发送到选定的翻译服务 */
async function translateBatch(
  lines: string[],
  target: string,
  options: CompletionOptions,
): Promise<string[]> {
  const { language, traditional, target_lang } = resolveTarget(options.provider, target);
  const q = lines.join("\n");
  switch (options.provider) {
    case "google": {
      const tl = language === "zh" ? (traditional ? "zh-TW" : "zh-CN") : language;
      const params = new URLSearchParams({ client: "gtx", sl: "auto", tl, dt: "t", q });
      const [parts] = await request<[Array<[string]>]>(
        `https://translate.googleapis.com/translate_a/single?${params}`,
      );
      return parts
        .map(([text]) => text)
        .join("")
        .trim()
        .split(/\r?\n/);
    }
    case "baidu": {
      const appid = options.baiduAppId.trim();
      const secret = options.baiduKey.trim();
      if (!appid || !secret) throw new Error("缺少百度翻译凭据");
      const salt = randomUUID();
      const sign = createHash("md5")
        .update(appid + q + salt + secret)
        .digest("hex");
      const codes: Record<string, string> = {
        zh: traditional ? "cht" : "zh",
        ja: "jp",
        ko: "kor",
        fr: "fra",
        es: "spa",
        de: "de",
        ru: "ru",
        it: "it",
        pt: "pt",
        ar: "ara",
        vi: "vie",
      };
      const params = new URLSearchParams({
        appid,
        q,
        salt,
        sign,
        from: "auto",
        to: codes[language] ?? language,
      });
      const result = await request<{ error_code?: string; trans_result: { dst: string }[] }>(
        "https://fanyi-api.baidu.com/api/trans/vip/translate",
        params,
      );
      if (result.error_code) throw Error(String(result.error_code));
      return result.trans_result.map((item) => item.dst);
    }
    case "deepl": {
      const key = options.deeplKey.trim();
      if (!key) throw new Error("缺少 DeepL 密钥");
      const host = key.endsWith(":fx") ? "api-free.deepl.com" : "api.deepl.com";

      const result = await request<{ translations: { text: string }[] }>(
        `https://${host}/v2/translate`,
        JSON.stringify({ text: lines, target_lang }),
        key,
      );
      return result.translations.map((item) => item.text);
    }
    case "deeplPublic": {
      const body = JSON.stringify({
        jsonrpc: "2.0",
        method: "LMT_handle_texts",
        id: Math.floor(Math.random() * 9000000) + 1000000,
        params: {
          texts: lines.map((text) => ({ text, requestAlternatives: 0 })),
          lang: { source_lang_user_selected: "auto", target_lang: target_lang.split("-")[0] },
          commonJobParams: target_lang.includes("-") ? { regionalVariant: target_lang } : undefined,
          splitting: "newlines",
          timestamp: Date.now(),
        },
      });
      const data = await request<{
        error?: { code: number };
        result: { texts: { text: string }[] };
      }>("https://www2.deepl.com/jsonrpc", body);
      if (data.error) throw Error("HTTP " + data.error.code);
      return data.result.texts.map((item) => item.text);
    }
    default:
      throw new Error("翻译服务无效");
  }
}

/** 分批翻译并校验行数，拒绝将错位结果写回歌词 */
export async function translateLines(
  lines: string[],
  target: string,
  options: CompletionOptions,
): Promise<string[]> {
  const output: string[] = [];
  for (let index = 0; index < lines.length;) {
    const batch: string[] = [];
    let bytes = 0;
    while (index < lines.length && batch.length < 30) {
      const line = lines[index].replace(/[\r\n]+/g, " ").trim();
      bytes += Buffer.byteLength(line) + 1;
      if (bytes > 1800 && batch.length) break;
      if (!line || bytes > 1800) throw new Error("歌词行无效或过长");
      batch.push(line);
      index++;
    }
    trace("provider.send", { index, target, batch, provider: options.provider });
    const translated = await translateBatch(batch, target, options);
    trace("provider.reply", { index, translated });
    if (
      translated.length !== batch.length ||
      translated.some((line) => typeof line !== "string" || !line.trim() || /[\r\n]/.test(line))
    )
      throw new Error("翻译结果与歌词行不匹配");
    output.push(...translated.map((line) => line.trim()));
    if (index < lines.length && options.provider === "baidu")
      await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return output;
}
