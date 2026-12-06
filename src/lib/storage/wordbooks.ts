import { del, deleteProgressOfWordbook, getAll, put, putMany } from "./db";
import { removeChallengeGroups } from "./challenge";
import type { Wordbook } from "@/lib/types";

export async function listWordbooks(): Promise<Wordbook[]> {
  const all = await getAll<Wordbook>("wordbooks");
  // 内置在前（按清单顺序），导入的在后（按导入时间倒序）
  return all.sort((a, b) => {
    if (!!a.builtin !== !!b.builtin) return a.builtin ? -1 : 1;
    if (a.builtin && b.builtin) return (a.order ?? 999) - (b.order ?? 999);
    return (b.importedAt ?? "").localeCompare(a.importedAt ?? "");
  });
}

export async function saveWordbook(wb: Wordbook): Promise<void> {
  await put("wordbooks", wb);
}

export async function saveWordbooks(list: Wordbook[]): Promise<void> {
  await putMany("wordbooks", list);
}

/** 删除词库，连同它派生出来的学习进度与挑战分组一起清理 */
export async function removeWordbook(id: string): Promise<void> {
  await del("wordbooks", id);
  await deleteProgressOfWordbook(id);
  await removeChallengeGroups(id);
}

export async function existingWordbookIds(): Promise<Set<string>> {
  const all = await getAll<Wordbook>("wordbooks");
  return new Set(all.map((w) => w.id));
}

/** 生成不与现有词库冲突的 id */
export function uniqueId(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}