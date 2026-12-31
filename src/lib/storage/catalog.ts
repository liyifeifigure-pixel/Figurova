import { shortenMeaning } from "@/lib/meaning";
import type { Wordbook } from "@/lib/types";
import { existingWordbookIds, readBooks, sortBooks } from "./wordbooks";

export type BookInfo = Omit<Wordbook, "entries"> & { count: number; playable: boolean };
const KEY = "figurova.catalog.v1";

export function describeBook({ entries, ...meta }: Wordbook): BookInfo {
  return { ...meta, count: entries.length,
    playable: entries.some(e => e.word.trim() && shortenMeaning(e.meaning).text) };
}

// 目录只是派生缓存。旧版本升级、恢复备份或清理缓存后可从原词库重建。
export function cacheCatalog(rows: BookInfo[] | null) {
  try {
    localStorage.removeItem(KEY);
    if (rows) localStorage.setItem(KEY, JSON.stringify(rows));
  } catch { /* 存储配额不足时下次按需重建 */ }
}

export async function loadCatalog(loaded: Wordbook[]) {
  const ids = await existingWordbookIds();
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) ?? "null") as BookInfo[] | null;
    if (Array.isArray(rows) && rows.length === ids.size &&
        rows.every(r => ids.has(r.id) && typeof r.name === "string" && Number.isInteger(r.count)) &&
        new Set(rows.map(r => r.id)).size === ids.size) return rows;
  } catch { /* 无有效缓存 */ }
  const known = new Set(loaded.map(w => w.id));
  const rows = loaded.map(describeBook);
  // 旧安装首次生成目录时逐本读取，避免同时持有所有词条。
  for (const id of ids) {
    if (known.has(id)) continue;
    const [book] = await readBooks([id]);
    if (book) rows.push(describeBook(book));
  }
  cacheCatalog(sortBooks(rows));
  return rows;
}
