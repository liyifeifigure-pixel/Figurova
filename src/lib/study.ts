// 学习服务：应用一次评分到某个单词，更新进度与每日打卡。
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

/**
 * 记录一次复习。
 * @param prev 该词已有进度（首次学习为 null）
 * @param isNew 本次是否为"新词首次学习"
 */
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

/** 连续打卡天数（截至 today，含今天；今天未打卡则从昨天往前算） */
export function computeStreak(checkins: Checkin[], today: string = todayStr()): number {
  if (!checkins.length) return 0;
  const byDate = new Map(checkins.map((c) => [c.date, c]));
  let streak = 0;
  let cursor = today;
  // 今天没打卡，则从昨天起算（不中断连续）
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

/** 总体完成度统计 */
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
