import { AsyncLocalStorage } from "node:async_hooks";
import { appendFile, rename, stat } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const context = new AsyncLocalStorage<{ id: string; start: number }>();
let file = "";
let queue = Promise.resolve();
let size = 0;

/** 仅开发主进程注册写入器，每个文件最多约 32 MiB */
export function startLyricTrace(dir: string) {
  file = join(dir, "lyric-completion.jsonl");
  queue = stat(file).then(
    (s) => {
      size = s.size;
    },
    () => {
      size = 0;
    },
  );
  trace("dev.ready", { pid: process.pid });
}

/** 关联同一次补全的并行任务和异步结果 */
export function traceRequest<T>(task: () => Promise<T>) {
  if (!file) return task();
  return context.run({ id: randomUUID(), start: Date.now() }, task);
}

/** 记录诊断快照，过滤认证字段，写入失败不影响播放 */
export function trace(stage: string, data: unknown) {
  if (!file) return;
  try {
    const ctx = context.getStore();
    const line =
      JSON.stringify(
        {
          time: new Date().toISOString(),
          id: ctx?.id,
          elapsedMs: ctx ? Date.now() - ctx.start : undefined,
          stage,
          data,
        },
        (key, value) => {
          if (
            /key$|baiduAppId|secret|authorization|cookie|password|accessToken|headers|baseUrl/i.test(
              key,
            ) &&
            key !== "versionKey"
          )
            return undefined;
          if (value instanceof Error)
            return { name: value.name, message: value.message, stack: value.stack };
          if (typeof value === "string")
            return value
              .replace(/(?:Bearer\s+|sk-)[\w.-]{8,}/gi, "[redacted]")
              .replace(/https?:\/\/[^\s"]+/gi, "[url]");
          return value;
        },
      ) + "\n";
    queue = queue
      .then(async () => {
        if (size > 32 * 1024 * 1024) {
          await rename(file, file + ".previous");
          size = 0;
        }
        await appendFile(file, line);
        size += Buffer.byteLength(line);
      })
      .catch(() => {});
  } catch {
    /* 不可序列化的调试数据不阻塞请求 */
  }
}
