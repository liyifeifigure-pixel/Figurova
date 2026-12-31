/**
 * 极简 IndexedDB Promise 封装 —— 零第三方依赖，离线可用。
 *
 * 对象仓库：
 *   settings  - 单例设置（keyPath: key）
 *   wordbooks - 词库（keyPath: id）
 *   progress  - 学习进度（keyPath: key = 归一化词形）
 *   checkins  - 每日打卡（keyPath: date）
 *   plans     - 学习日程表（keyPath: wordbookId，一本词库一张表）
 *   challengeGroups - 挑战分组（keyPath: wordbookId，一本词库一条）
 */

import type { Checkin, Progress } from "@/lib/types";

const DB_NAME = "figurova";
const DB_VERSION = 3;

export type StoreName =
  | "settings"
  | "wordbooks"
  | "progress"
  | "checkins"
  | "plans"
  | "challengeGroups";

const KEY_PATHS: Record<StoreName, string> = {
  settings: "key",
  wordbooks: "id",
  progress: "key",
  checkins: "date",
  plans: "wordbookId",
  challengeGroups: "wordbookId",
};

// 只在学习数据事务成功提交后通知统计页，避免读取尚未提交的结果。
let revision = 0;
const listeners = new Set<() => void>();
export const studyRevision = () => revision;
export function subscribeStudy(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function trackStudyWrites(tx: IDBTransaction) {
  if (!tx.objectStoreNames.contains("progress") && !tx.objectStoreNames.contains("checkins")) return;
  tx.addEventListener("complete", () => {
    revision++;
    for (const listener of listeners) listener();
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of Object.keys(KEY_PATHS) as StoreName[]) {
        if (db.objectStoreNames.contains(name)) continue;
        db.createObjectStore(name, { keyPath: KEY_PATHS[name] });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB 被其它窗口占用，请关掉多余的 Figurova 窗口"));
  });
  return dbPromise;
}

export async function get<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDB();
  return new Promise<T | undefined>((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDB();
  return new Promise<T[]>((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

/** 批量写入：同一个事务里 put 多条，比逐条 put 快得多（播种内置词库用） */
export async function putMany<T>(store: StoreName, values: T[]): Promise<void> {
  if (!values.length) return;
  const db = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    trackStudyWrites(tx);
    const os = tx.objectStore(store);
    for (const v of values) os.put(v as unknown as Record<string, unknown>);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * 一次学习结果落库：单词进度 + 当日打卡写在同一个事务里。
 *
 * 分开写会出现「词已学会、打卡没记」——第二天配额多给一个，
 * 而且恢复计划时判断不出这个词其实已经完成。
 */
export async function commitStudyResult(progress: Progress, checkin: Checkin): Promise<void> {
  const db = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["progress", "checkins"], "readwrite");
    trackStudyWrites(tx);
    tx.objectStore("progress").put(progress);
    tx.objectStore("checkins").put(checkin);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function put<T>(store: StoreName, value: T): Promise<void> {
  return putMany(store, [value]);
}

export async function del(store: StoreName, key: IDBValidKey): Promise<void> {
  const db = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    trackStudyWrites(tx);
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** 删除某个词库派生出来的进度（删词库时清理） */
export async function deleteProgressOfWordbook(wordbookId: string): Promise<void> {
  const all = await getAll<{ key: string; sourceWordbookId: string }>("progress");
  const doomed = all.filter((p) => p.sourceWordbookId === wordbookId).map((p) => p.key);
  if (!doomed.length) return;
  const db = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("progress", "readwrite");
    trackStudyWrites(tx);
    const os = tx.objectStore("progress");
    for (const k of doomed) os.delete(k);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * 已经学过的词形集合。
 * 排期时用它跳过「在别的词库里已经学过」的归一化重复词 —— 同一个词全局只学一次。
 */
export async function learnedWordKeys(): Promise<Set<string>> {
  const all = await getAll<{ key: string; state?: { learnDay: string | null } }>("progress");
  const keys = new Set<string>();
  for (const p of all) {
    if (p.state?.learnDay) keys.add(p.key);
  }
  return keys;
}
