import type { Wordbook, Settings, Progress, WordEntry } from "./types";
import { todayStr } from "./date";
import { buildPlan } from "./srs/planner";

export interface TodayQueue {
  date: string;
  newWords: WordEntry[];
  reviewWords: WordEntry[];
  newCount: number;
  reviewCount: number;
  total: number;
  introducedCount: number;
  totalWords: number;
  learnedSoFar: number;
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const result = [...arr];
  let s = seed;
  for (let i = result.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function buildTodayQueue(
  wordbook: Wordbook,
  settings: Settings,
  progress: Progress[],
  date: string = todayStr(),
): TodayQueue {
  const map = new Map<string, Progress>();
  for (const p of progress) {
    if (p.wordbookId === wordbook.id) map.set(p.wordId, p);
  }

  const allNew: WordEntry[] = [];
  for (const e of wordbook.entries) {
    if (!map.has(e.word)) allNew.push(e);
  }
  const seed = hashSeed(date + ":" + wordbook.id);
  const newWords = seededShuffle(allNew, seed).slice(0, settings.newPerDay);

  const reviewWords: WordEntry[] = [];
  for (const e of wordbook.entries) {
    const p = map.get(e.word);
    if (!p) continue;
    if (p.state.status === "new") continue;
    if (p.state.dueDate <= date) reviewWords.push(e);
  }
  if (settings.reviewCap > 0 && reviewWords.length > settings.reviewCap) {
    reviewWords.length = settings.reviewCap;
  }

  return {
    date,
    newWords,
    reviewWords,
    newCount: newWords.length,
    reviewCount: reviewWords.length,
    total: newWords.length + reviewWords.length,
    introducedCount: map.size,
    totalWords: wordbook.entries.length,
    learnedSoFar: map.size,
  };
}

export function previewPlan(wordbook: Wordbook, settings: Settings, days = 10) {
  return buildPlan({
    totalWords: wordbook.entries.length,
    newPerDay: settings.newPerDay,
    reviewCapPerDay: settings.reviewCap > 0 ? settings.reviewCap : undefined,
    dailyCap: settings.newPerDay + (settings.reviewCap > 0 ? settings.reviewCap : 50),
    assumeGrade: 2,
    maxDays: days,
  });
}
