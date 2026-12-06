import { del, getAll, get, put, putMany } from "./db";
import type { Progress } from "@/lib/types";

export async function listProgress(): Promise<Progress[]> {
  return getAll<Progress>("progress");
}

export async function getProgress(key: string): Promise<Progress | undefined> {
  return get<Progress>("progress", key);
}

export async function saveProgress(p: Progress): Promise<void> {
  await put("progress", p);
}

export async function saveProgressMany(list: Progress[]): Promise<void> {
  await putMany("progress", list);
}

export async function removeProgress(key: string): Promise<void> {
  await del("progress", key);
}

/** 归一化词形 -> 进度，供今日队列快速比对 */
export async function progressMap(): Promise<Map<string, Progress>> {
  const all = await listProgress();
  return new Map(all.map((p) => [p.key, p]));
}