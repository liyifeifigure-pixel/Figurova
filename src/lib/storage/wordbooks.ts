import type { Wordbook } from "../types";
import { getAll, put, del } from "./db";
import { normalizeWordbook } from "../wordbook/normalize";

/** 加载全部词库（内置优先，再按名称排序） */
export async function loadWordbooks(): Promise<Wordbook[]> {
  const list = await getAll<Wordbook>("wordbooks");
  return list.sort((a, b) =>
    a.builtin === b.builtin
      ? a.name.localeCompare(b.name, "zh")
      : a.builtin
        ? -1
        : 1,
  );
}

export async function saveWordbook(wb: Wordbook): Promise<void> {
  await put("wordbooks", wb);
}

export async function deleteWordbook(id: string): Promise<void> {
  await del("wordbooks", id);
}

/** 首次运行时把内置词库写入 IndexedDB（已存在则跳过，尊重用户删除） */
export async function seedBuiltins(rawList: any[]): Promise<void> {
  const existing = await loadWordbooks();
  const ids = new Set(existing.map((w) => w.id));
  for (const raw of rawList) {
    if (!raw || !raw.id || ids.has(raw.id)) continue;
    const wb = normalizeWordbook(raw, { builtin: true });
    await saveWordbook(wb);
  }
}
