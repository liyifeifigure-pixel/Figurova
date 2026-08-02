// 运行时每日任务调度（基于真实进度 + 设置，而非一次性排期表）。
// 设计：
//   - 新词：按词库顺序，取"尚未开始学习（无进度记录）"的前 newPerDay 个。
//   - 复习：有进度记录、且状态非 new（已正式学习过）、且 dueDate <= 今天 的词。
//   - 复习受 reviewCap 约束（0 = 不限）。
// 这样每天稳定推进新词，旧词按 SM-2 到期日回流，天然实现"每天有新词和旧词"。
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
  /** 今天之前（不含今天）已累计完成的学习量，用于进度展示 */
  learnedSoFar: number;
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

  const newWords: WordEntry[] = [];
  for (const e of wordbook.entries) {
    if (newWords.length >= settings.newPerDay) break;
    if (!map.has(e.word)) newWords.push(e);
  }

  const reviewWords: WordEntry[] = [];
  for (const e of wordbook.entries) {
    const p = map.get(e.word);
    if (!p) continue;
    if (p.state.status === "new") continue; // 还没正式学习过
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

/** 基于静态排期器，给出未来若干天的预览（用于"排期表"展示） */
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
