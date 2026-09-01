import type { Grade } from "./srs/types";

export function normalizeSpelling(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

export function levenshtein(a: string, b: string): number {
  const s = normalizeSpelling(a);
  const t = normalizeSpelling(b);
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
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

export function spellSimilarity(a: string, b: string): number {
  const x = normalizeSpelling(a);
  const y = normalizeSpelling(b);
  if (!x && !y) return 1;
  if (!x || !y) return 0;
  const d = levenshtein(x, y);
  const max = Math.max(x.length, y.length);
  return max === 0 ? 1 : 1 - d / max;
}

export function gradeForSpelling(input: string, target: string, tolerancePct: number): Grade {
  if (normalizeSpelling(input) === normalizeSpelling(target)) return 3;
  const sim = spellSimilarity(input, target);
  return sim >= tolerancePct / 100 ? 2 : 0;
}
