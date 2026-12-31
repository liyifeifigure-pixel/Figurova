import { wordKey, type WordEntry, type Wordbook } from "@/lib/types";

// 词库重新导入后 entries 会被替换，旧索引可随原数组回收。
const indexes = new WeakMap<WordEntry[], Map<string, WordEntry>>();

export function indexOfBook({ entries }: Wordbook) {
  let index = indexes.get(entries);
  if (!index) {
    index = new Map();
    for (const entry of entries) {
      const key = wordKey(entry.word);
      if (key && !index.has(key)) index.set(key, entry);
    }
    indexes.set(entries, index);
  }
  return index;
}
