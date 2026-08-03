// 形近词判定：以 find-similar 为引擎捞候选，再用 QWERTY 键盘相邻权重重排，
// 取出最像的 K 个作为干扰项。候选池取同一词库同伴词，无需外部数据。
import { findSimilar } from "find-similar";
import type { WordEntry } from "../types";

// QWERTY 相邻键映射：用于判断两个字符是否"手滑易混"。
const QWERTY_ADJ: Record<string, string[]> = {
  q: ["w", "a"], w: ["q", "e", "a", "s"], e: ["w", "r", "s", "d"], r: ["e", "t", "d", "f"],
  t: ["r", "y", "f", "g"], y: ["t", "u", "g", "h"], u: ["y", "i", "h", "j"], i: ["u", "o", "j", "k"],
  o: ["i", "p", "k", "l"], p: ["o", "l"],
  a: ["q", "w", "s", "z"], s: ["w", "e", "a", "d", "z", "x"], d: ["e", "r", "s", "f", "x", "c"],
  f: ["r", "t", "d", "g", "c", "v"], g: ["t", "y", "f", "h", "v", "b"], h: ["y", "u", "g", "j", "b", "n"],
  j: ["u", "i", "h", "k", "n", "m"], k: ["i", "o", "j", "l", "m"], l: ["o", "p", "k"],
  z: ["a", "s", "x"], x: ["s", "d", "z", "c"], c: ["d", "f", "x", "v"], v: ["f", "g", "c", "b"],
  b: ["g", "h", "v", "n"], n: ["h", "j", "b", "m"], m: ["j", "k", "n"],
};

function adjacent(a: string, b: string): boolean {
  const na = a.toLowerCase();
  const nb = b.toLowerCase();
  if (na === nb) return false;
  return (QWERTY_ADJ[na] ?? []).includes(nb) || (QWERTY_ADJ[nb] ?? []).includes(na);
}

/** 键盘相邻的替换代价更低（0.5），其余 1；插入/删除 1。 */
function weightedDist(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let cur = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = adjacent(s[i - 1], t[j - 1]) ? 0.5 : s[i - 1] === t[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

/**
 * 从同伴词池中找出与目标最"形近"的 K 个词（排除目标本身）。
 * 用 find-similar 做初步候选召回（编辑距离 + 相似度阈值），再用键盘权重精排。
 */
export function findConfusables(target: string, pool: WordEntry[], k = 3): WordEntry[] {
  const words = pool.map((e) => e.word);
  let sim: string[] = [];
  try {
    sim = findSimilar(target, words, { criteria: 0.34, maxScore: 3 });
  } catch {
    sim = [];
  }
  const entries = sim
    .filter((w) => w.toLowerCase() !== target.toLowerCase())
    .map((w) => pool.find((e) => e.word.toLowerCase() === w.toLowerCase()))
    .filter((e): e is WordEntry => Boolean(e));
  entries.sort((x, y) => weightedDist(target, x.word) - weightedDist(target, y.word));
  return entries.slice(0, k);
}
