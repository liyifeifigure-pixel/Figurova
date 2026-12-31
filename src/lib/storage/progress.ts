import { openDB, del, getAll, get, put, putMany } from "./db";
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
// 在同一只读事务里批量查找，避免逐词等待或读取整张进度表。
export async function progressForKeys(keys: string[]): Promise<Map<string, Progress>> {
  const result = new Map<string, Progress>();
  if (!keys.length) return result;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("progress", "readonly");
    const store = tx.objectStore("progress");
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error ?? new Error("读取学习进度失败"));
    for (const key of new Set(keys)) {
      const request = store.get(key);
      request.onsuccess = () => {
        if (request.result) result.set(key, request.result);
      };
    }
  });
}
