/** 仅按正文时间轴判定 AM 歌词格式，忽略头部字幕与发音的时间戳 */
export const appleMusicLyricFormat = (text: string): "ttml" | "ttmlLine" =>
  /<span\b[^>]*\b(?:begin|end)\s*=/i.test(text.split(/<body\b/i).at(-1) ?? "")
    ? "ttml"
    : "ttmlLine";
