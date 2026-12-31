import { cacheCatalog } from "./catalog";
/**
 * 全量备份与恢复。
 *
 * 一次导出 IndexedDB 里所有表（设置、词库、进度、打卡、日程、挑战分组），
 * 导入时在一个读写事务里整库替换 —— 要么全成功，要么全不动。
 *
 * 只处理数据本体，文件读写交给 lib/fs-io。
 */

import { openDB, trackStudyWrites, type StoreName } from "./db";

export const BACKUP_APP = "figurova";
export const BACKUP_FORMAT = 1;

/** 备份覆盖的表；缺一张都算备份不完整 */
export const BACKUP_STORES: StoreName[] = [
  "settings",
  "wordbooks",
  "progress",
  "checkins",
  "plans",
  "challengeGroups",
];

export interface BackupFile {
  app: string;
  format: number;
  exportedAt: string;
  data: Record<StoreName, unknown[]>;
}

/** 文件名按日期，便于同一目录里区分多份备份 */
export function backupFileName(d = new Date()): string {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `figurova-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
}

export async function buildBackup(): Promise<BackupFile> {
  const db = await openDB();
  return new Promise<BackupFile>((resolve, reject) => {
    const tx = db.transaction(BACKUP_STORES, "readonly");
    const reqs = BACKUP_STORES.map((name) => tx.objectStore(name).getAll());
    tx.oncomplete = () => {
      const data = {} as Record<StoreName, unknown[]>;
      BACKUP_STORES.forEach((name, i) => {
        data[name] = reqs[i].result as unknown[];
      });
      resolve({
        app: BACKUP_APP,
        format: BACKUP_FORMAT,
        exportedAt: new Date().toISOString(),
        data,
      });
    };
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * 用备份内容整库替换。
 *
 * 校验放在清表之前：格式不对、缺表、条目不是对象都直接拒绝，绝不半路清空。
 */
export async function restoreBackup(text: string): Promise<Record<StoreName, number>> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("文件不是有效的 JSON");
  }

  const file = raw as Partial<BackupFile>;
  if (!file || file.app !== BACKUP_APP) throw new Error("不是 Figurova 的备份文件");
  if (!file.data || typeof file.data !== "object") throw new Error("备份内容为空");

  const missing = BACKUP_STORES.filter((n) => !Array.isArray(file.data?.[n]));
  if (missing.length) throw new Error(`备份缺少数据表：${missing.join("、")}`);

  const db = await openDB();
  const counts = {} as Record<StoreName, number>;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(BACKUP_STORES, "readwrite");
    trackStudyWrites(tx);
    for (const name of BACKUP_STORES) {
      const rows = file.data![name] as unknown[];
      counts[name] = rows.length;
      const store = tx.objectStore(name);
      store.clear();
      for (const row of rows) {
        if (!row || typeof row !== "object") throw new Error(`${name} 里有无效条目`);
        store.put(row as Record<string, unknown>);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("导入已中断，原有数据未改动"));
  });

  cacheCatalog(null);
  return counts;
}
