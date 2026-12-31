/**
 * 今日打卡状态。
 *
 * 只负责三件事：组出今天的队列、逐词判定、把结果写进进度与打卡记录。
 * 队列本身复用 scheduler.buildTodayQueue —— 页面不自己算间隔。
 *
 * 新词与复习的判定入口分开：新词走完「选释义 → 打字 → 拼写」三段后调 completeNew，
 * 复习仍是四档自评，调 grade。页面自己管阶段推进，store 只管落库。
 *
 * 日程表（plans）是纯后端概念，这里不读也不用。
 */

import { create } from "zustand";
import type { Checkin, Progress } from "@/lib/types";
import { schedulerConfigFrom, useWordbooks } from "@/stores/wordbooks";
import {
  applyReview,
  todayStr,
  type Grade,
} from "@/modules/scheduler/scheduler";
import { getProgress } from "@/lib/storage/progress";
import { emptyCheckin, getCheckin, saveCheckin } from "@/lib/storage/checkins";
import { commitStudyResult } from "@/lib/storage/db";
import { loadTodayQueue, type QueueItem } from "@/features/study/todayQueue";
export type { QueueItem } from "@/features/study/todayQueue";

interface StudyState {
  ready: boolean;
  error: string | null;
  date: string;
  items: QueueItem[];
  checkin: Checkin;
  init: () => Promise<void>;
  /** 新词走完三段并拼对：写进度、记新学数，不计正确率 */
  completeNew: (item: QueueItem) => Promise<void>;
  /** 复习的四档自评 */
  grade: (item: QueueItem, g: Grade) => Promise<void>;
}

export const useStudy = create<StudyState>((set, get) => {
  /** 写一个词的进度并推进打卡计数；首次学习不看评分，间隔由 scheduler 决定 */
  const writeItem = async (item: QueueItem, g: Grade, countCorrect: boolean) => {
    const { date, checkin } = get();
    const cfg = schedulerConfigFrom(useWordbooks.getState().settings);
    const nextState = applyReview(item.state, date, g, cfg);
    const now = new Date().toISOString();
    const existing = await getProgress(item.key);

    const progress: Progress = {
      key: item.key,
      sourceWordbookId: existing?.sourceWordbookId ?? item.wordbookId,
      state: nextState,
      // 首次学习不计入复习次数
      reviewCount: (existing?.reviewCount ?? 0) + (existing?.state.learnDay ? 1 : 0),
      lastReviewDate: date,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    // 按词形去重：同一个词重复提交不会把打卡数量算两遍
    const next: Checkin = { ...checkin };
    let counted = false;
    if (item.kind === "new") {
      const done = checkin.completedNewIds ?? [];
      if (!done.includes(item.key)) {
        next.completedNewIds = [...done, item.key];
        next.newDone = checkin.newDone + 1;
        counted = true;
      }
    } else {
      const done = checkin.completedReviewIds ?? [];
      if (!done.includes(item.key)) {
        next.completedReviewIds = [...done, item.key];
        next.reviewDone = checkin.reviewDone + 1;
        counted = true;
      }
    }
    next.totalDone = next.newDone + next.reviewDone;
    if (counted && countCorrect && g >= (cfg.passGrade ?? 2)) next.correctCount += 1;

    // 进度与打卡同事务：不会出现「词已学会、打卡没记」
    await commitStudyResult(progress, next);

    set({ checkin: next });
  };

  return {
    ready: false,
    error: null,
    date: todayStr(),
    items: [],
    checkin: emptyCheckin(todayStr()),

    init: async () => {
      const books = useWordbooks.getState();
      await books.init();

      const { wordbooks, settings } = useWordbooks.getState();
      const date = todayStr();

      try {
        const checkin = (await getCheckin(date)) ?? emptyCheckin(date);
        const { items, updatedPlan } = await loadTodayQueue(
          wordbooks, settings, checkin, schedulerConfigFrom(settings),
        );
        if (updatedPlan) await saveCheckin(updatedPlan);
        set({ ready: true, error: null, date, items, checkin: updatedPlan ?? checkin });
      } catch (err) {
        set({ ready: true, error: err instanceof Error ? err.message : String(err) });
      }
    },

    completeNew: async (item) => {
      await writeItem(item, 3, false);
    },

    grade: async (item, g) => {
      await writeItem(item, g, true);
    },
  };
});
