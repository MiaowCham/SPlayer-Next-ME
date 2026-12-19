/**
 * GitHub 仓库相关接口
 */

/** 贡献者信息 */
export interface Contributor {
  /** 用户名 */
  login: string;
  /** 主页地址 */
  htmlUrl: string;
  /** 头像地址 */
  avatar: string;
}

/** 恢复上次成功的公开名单，忽略损坏或异常链接 */
export function readContributors(repo: string): { time: number; list: Contributor[] } {
  try {
    const value = JSON.parse(localStorage.getItem("contributors:" + repo) ?? "null");
    if (
      Number.isFinite(value?.time) &&
      value.time <= Date.now() &&
      Array.isArray(value.list) &&
      value.list.every(
        (c: Contributor) =>
          typeof c?.login === "string" &&
          c.htmlUrl === "https://github.com/" + c.login &&
          typeof c.avatar === "string" &&
          c.avatar.startsWith("https://avatars.githubusercontent.com/"),
      )
    )
      return value;
  } catch {
    /* 无缓存时使用随包快照 */
  }
  return { time: 0, list: [] };
}

/** 逐页读取指定仓库的公开贡献者，排除机器人和匿名记录 */
export const getContributors = async (
  repoSlug: "SPlayer-Dev/SPlayer-Next" | "MiaowCham/SPlayer-Next-ME" = "SPlayer-Dev/SPlayer-Next",
): Promise<Contributor[]> => {
  const result: Contributor[] = [];
  for (let page = 1; ; page++) {
    const res = await fetch(
      `https://api.github.com/repos/${repoSlug}/contributors?per_page=100&page=${page}`,
      { signal: AbortSignal.timeout(15000) },
    );
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error("Invalid GitHub contributors");
    for (const item of data) {
      if (item.type !== "User" || !item.login || item.login === "type-bot") continue;
      result.push({ login: item.login, htmlUrl: item.html_url, avatar: item.avatar_url });
    }
    if (!res.headers.get("link")?.includes('rel="next"')) break;
  }
  return result;
};
