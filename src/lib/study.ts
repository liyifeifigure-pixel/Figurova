import type { Wordbook, Settings, Progress, Checkin } from "./types";
import type { Grade } from "./srs/types";
import { getAlgorithm } from "./srs";
import { progressKey, saveProgress, loadAllProgress } from "./storage/progress";
import { saveCheckin, loadCheckins } from "./storage/checkins";
import { todayStr } from "./date";

export interface ReviewOutcome {
  progress: Progress;
  correct: boolean;
  requeueToday: boolean;
  nextIntervalLabel: string;
}

export async function recordReview(
  wordbook: Wordbook,
  settings: Settings,
  wordId: string,
  grade: Grade,
  prev: Progress | null,
  isNew: boolean,
): Promise<ReviewOutcome> {
  const algo = getAlgorithm(settings.algorithmId);
  const now = todayStr();
  const baseState = prev ? prev.state : algo.initialState();
  const r = algo.review(baseState, grade);

  const progress: Progress = {
    wordbookId: wordbook.id,
    wordId,
    state: r.state,
    reviewCount: (prev?.reviewCount ?? 0) + 1,
    lastReviewDate: now,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  await saveProgress(progress);
  await bumpCheckin(now, isNew, r.correct);
  return {
    progress,
    correct: r.correct,
    requeueToday: r.requeueToday,
    nextIntervalLabel: r.nextIntervalLabel,
  };
}

async function bumpCheckin(date: string, isNew: boolean, correct: boolean) {
  const list = await loadCheckins();
  const found = list.find((c) => c.date === date);
  const c: Checkin = found ?? {
    date,
    newDone: 0,
    reviewDone: 0,
    correctCount: 0,
    totalDone: 0,
  };
  c.totalDone += 1;
  if (isNew) c.newDone += 1;
  else c.reviewDone += 1;
  if (correct) c.correctCount += 1;
  await saveCheckin(c);
}

export function computeStreak(checkins: Checkin[], today: string = todayStr()): number {
  if (!checkins.length) return 0;
  const byDate = new Map(checkins.map((c) => [c.date, c]));
  let streak = 0;
  let cursor = today;
  if (!byDate.has(cursor) || byDate.get(cursor)!.totalDone === 0) {
    cursor = shift(cursor, -1);
  }
  while (true) {
    const c = byDate.get(cursor);
    if (!c || c.totalDone === 0) break;
    streak += 1;
    cursor = shift(cursor, -1);
  }
  return streak;
}

function shift(date: string, offset: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offset);
  const p = (n: number) => (n < 10 ? "0" + n : "" + n);
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

export function summarize(checkins: Checkin[]) {
  let totalReviews = 0;
  let correct = 0;
  let newLearned = 0;
  for (const c of checkins) {
    totalReviews += c.totalDone;
    correct += c.correctCount;
    newLearned += c.newDone;
  }
  return {
    totalReviews,
    correct,
    newLearned,
    accuracy: totalReviews ? Math.round((correct / totalReviews) * 100) : 0,
    days: checkins.length,
  };
}
