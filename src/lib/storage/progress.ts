import type { Progress } from "../types";
import { getAll, put, clearStore } from "./db";

export function progressKey(wordbookId: string, wordId: string): string {
  return `${wordbookId}::${wordId}`;
}

/** 加载全部进度（剥离内部 key 字段） */
export async function loadAllProgress(): Promise<Progress[]> {
  const list = await getAll<Progress & { key: string }>("progress");
  return list.map(({ key, ...rest }) => rest as Progress);
}

export async function saveProgress(p: Progress): Promise<void> {
  await put("progress", { ...p, key: progressKey(p.wordbookId, p.wordId) });
}

export async function clearAllProgress(): Promise<void> {
  await clearStore("progress");
}
