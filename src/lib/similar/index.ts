import { useEffect, useMemo, useState } from "react";
import { wordKey, type WordEntry } from "@/lib/types";
import { useWordbooks } from "@/stores/wordbooks";

/**
 * 形近词索引。由 scripts/build-similar.mjs 离线生成，随词库一起放在
 * public/wordbooks/similar.json；键是归一化词形，值也是归一化词形。
 */
export type SimilarMap = Record<string, string[]>;

/** 一个形近词：词形 + 可选释义（该词不在任何已加载词库里时没有释义） */
export interface SimilarEntry {
  word: string;
  entry?: WordEntry;
}

/** 每个词最多展示几个形近词（生成端按同一上限裁剪） */
export const SIMILAR_LIMIT = 4;

const URL = "/wordbooks/similar.json";

let cached: SimilarMap | null = null;
let pending: Promise<SimilarMap> | null = null;

/** 读取形近词索引。索引缺失不该挡住学习流程，失败时退回空表 */
export function loadSimilar(): Promise<SimilarMap> {
  if (cached) return Promise.resolve(cached);
  pending ??= fetch(URL, { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((raw: { map?: SimilarMap }) => (cached = raw?.map ?? {}))
    .catch(() => (cached = {}));
  return pending;
}

/** 取一个词的形近词（归一化词形） */
export function similarOf(map: SimilarMap, word: string): string[] {
  return map[wordKey(word)] ?? [];
}

/** 形近词 + 释义。纯函数版：一次渲染多行时复用同一份 map / index */
export function similarEntries(
  map: SimilarMap,
  index: Map<string, WordEntry>,
  word: string,
  limit = SIMILAR_LIMIT,
): SimilarEntry[] {
  return similarOf(map, word)
    .slice(0, limit)
    .map((w) => ({ word: w, entry: index.get(w) }));
}

/** 形近词索引；首帧是空表，加载完成后触发重渲染 */
export function useSimilarMap(): SimilarMap {
  const [map, setMap] = useState<SimilarMap>(() => cached ?? {});
  useEffect(() => {
    let alive = true;
    void loadSimilar().then((m) => {
      if (alive) setMap(m);
    });
    return () => {
      alive = false;
    };
  }, []);
  return map;
}

/**
 * 全词库的词形 → 词条索引，用来给形近词配释义。
 * 词表可能上万条，用进程级缓存按 books 引用共享，避免列表里每行各建一份。
 */
let entryIndexCache: { books: unknown; index: Map<string, WordEntry> } | null = null;

export function useEntryIndex(): Map<string, WordEntry> {
  const books = useWordbooks((s) => s.wordbooks);
  return useMemo(() => {
    if (entryIndexCache && entryIndexCache.books === books) return entryIndexCache.index;
    const index = new Map<string, WordEntry>();
    for (const book of books) {
      for (const entry of book.entries) {
        const key = wordKey(entry.word);
        // 同一个词出现在多本词库里时取第一本，与 Progress.sourceWordbookId 的口径一致
        if (key && !index.has(key)) index.set(key, entry);
      }
    }
    entryIndexCache = { books, index };
    return index;
  }, [books]);
}

/** 单个词的形近词（带释义），供学习页词卡直接用 */
export function useSimilarEntries(word: string): SimilarEntry[] {
  const map = useSimilarMap();
  const index = useEntryIndex();
  return useMemo(() => similarEntries(map, index, word), [map, index, word]);
}