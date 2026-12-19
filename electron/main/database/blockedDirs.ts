import path from "node:path";
import { getDb } from "./index";

/** 按平台路径规则匹配目录自身及其子路径 */
export const containsPath = (root: string, target: string): boolean => {
  const relative = path.relative(root, target);
  return relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
};

/** 获取持久化的屏蔽目录 */
export const getBlockedDirs = (): string[] =>
  getDb().prepare("SELECT path FROM blocked_dirs ORDER BY path").pluck().all() as string[];

/** 仅清理曲库索引，保留歌单关联，重新扫描后可按路径恢复 */
export const blockDir = (dir: string): void => {
  const db = getDb();
  db.transaction(() => {
    db.prepare("INSERT INTO blocked_dirs(path) VALUES (?)").run(dir);
    const rows = db.prepare("SELECT id, path, cue_path, cue_audio_path FROM tracks").all() as {
      id: string;
      path: string;
      cue_path: string | null;
      cue_audio_path: string | null;
    }[];
    const remove = db.prepare("DELETE FROM tracks WHERE id = ?");
    for (const row of rows) {
      if (
        [row.path, row.cue_path, row.cue_audio_path].some((file) => file && containsPath(dir, file))
      ) {
        remove.run(row.id);
      }
    }
  })();
};

/** 解除指定目录的屏蔽，保留独立屏蔽的子目录 */
export const unblockDir = (dir: string): void => {
  getDb().prepare("DELETE FROM blocked_dirs WHERE path = ?").run(dir);
};
