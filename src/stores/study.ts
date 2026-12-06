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
import type { Checkin, Progress, WordEntry, Wordbook } from "@/lib/types";
import { wordKey } from "@/lib/types";
import { schedulerConfigFrom, useWordbooks } from "@/stores/wordbooks";
import {
  applyReview,
  buildTodayQueue,
  createWordState,
  todayStr,
  type Grade,
  type WordState,
} from "@/modules/scheduler/scheduler";
import { getProgress, progressMap } from "@/lib/storage/progress";
import { emptyCheckin, getCheckin, saveCheckin } from "@/lib/storage/checkins";
import { commitStudyResult } from "@/lib/storage/db";
import { queueScope } from "@/lib/storage/session";

export interface QueueItem {
  /** 归一化词形 */
  key: string;
  kind: "new" | "review";
  entry: WordEntry;
  /** 释义来源词库 */
  wordbookId: string;
  wordbookName: string;
  /** 判定前的状态（本地副本，落库在 grade 里做） */
  state: WordState;
}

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

/** 词库内 词形 -> 词条 的索引 */
type BookIndex = Map<string, Map<string, WordEntry>>;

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
        const enabled = wordbooks.filter((w) => settings.enabledWordbookIds.includes(w.id));

        if (!enabled.length) {
          set({ ready: true, error: null, date, items: [], checkin });
          return;
        }

        const byBook: BookIndex = new Map();
        for (const w of wordbooks) {
          const m = new Map<string, WordEntry>();
          for (const e of w.entries) {
            const k = wordKey(e.word);
            if (k && !m.has(k)) m.set(k, e);
          }
          byBook.set(w.id, m);
        }

        // 新词池：当前词库优先，再按启用顺序补齐；跨词库按词形去重
        const ordered: Wordbook[] = [];
        const current = enabled.find((w) => w.id === settings.currentWordbookId);
        if (current) ordered.push(current);
        for (const w of enabled) if (w !== current) ordered.push(w);

        const pool = new Map<
          string,
          { entry: WordEntry; wordbookId: string; wordbookName: string }
        >();
        for (const w of ordered) {
          for (const [k, entry] of byBook.get(w.id) ?? []) {
            if (!pool.has(k)) pool.set(k, { entry, wordbookId: w.id, wordbookName: w.name });
          }
        }

        const progress = await progressMap();

        // 今日队列只针对当前词库：别的词库的到期词不再混进来
        // （学高中就只学高中、只复习高中，停用的词库也不会再冒出来）
        const focusBook = current ?? ordered[0];
        const states: WordState[] = [];
        for (const k of byBook.get(focusBook.id)?.keys() ?? []) {
          const p = progress.get(k);
          states.push(p ? { ...p.state, id: k } : createWordState(k));
        }

        const cfg = schedulerConfigFrom(settings);
        const scope = queueScope(date, settings);

        const resolveEntry = (key: string, kind: "new" | "review") => {
          const src = kind === "review" ? progress.get(key)?.sourceWordbookId : undefined;
          if (src) {
            const hit = byBook.get(src)?.get(key);
            if (hit) return { entry: hit, wordbookId: src };
          }
          const hit = pool.get(key);
          if (hit) return { entry: hit.entry, wordbookId: hit.wordbookId };
          return null;
        };

        const toItem = (w: WordState, kind: "new" | "review"): QueueItem | null => {
          const hit = resolveEntry(w.id, kind);
          if (!hit) return null;
          const book = wordbooks.find((x) => x.id === hit.wordbookId);
          return {
            key: w.id,
            kind,
            entry: hit.entry,
            wordbookId: hit.wordbookId,
            wordbookName: book?.name ?? "—",
            state: w,
          };
        };

        // 当日计划已落库就直接复用：日期种子只保证「同一份池子」洗出同一结果，
        // 中途完成几个词后池子变了，再洗就是另一批 —— 所以同一天绝不重新洗牌。
        const planValid =
          checkin.planScope === scope &&
          (checkin.plannedNewIds?.length ?? 0) + (checkin.plannedReviewIds?.length ?? 0) > 0;

        let items: QueueItem[];
        let nextCheckin = checkin;

        if (planValid) {
          const doneNew = new Set(checkin.completedNewIds ?? []);
          const doneReview = new Set(checkin.completedReviewIds ?? []);
          const stateOf = (k: string) => ({ ...(progress.get(k)?.state ?? createWordState(k)), id: k });

          items = [
            ...(checkin.plannedNewIds ?? [])
              .filter((k) => !doneNew.has(k))
              .map((k) => toItem(stateOf(k), "new")),
            ...(checkin.plannedReviewIds ?? [])
              .filter((k) => !doneReview.has(k))
              .map((k) => toItem(stateOf(k), "review")),
          ].filter((x): x is QueueItem => x !== null);
        } else {
          // 新词配额 = 每日上限 − 今天已完成的新词数
          const quota = Math.max(0, settings.newPerDay - checkin.newDone);
          const queue = buildTodayQueue(states, date, cfg, quota);

          items = [
            ...queue.newWords.map((w) => toItem(w, "new")),
            ...queue.reviewWords.map((w) => toItem(w, "review")),
          ].filter((x): x is QueueItem => x !== null);

          // 计划落盘：今天之内再进（或换页面回来）都是同一批词
          nextCheckin = {
            ...checkin,
            planScope: scope,
            plannedNewIds: queue.newWords.map((w) => w.id),
            plannedReviewIds: queue.reviewWords.map((w) => w.id),
            completedNewIds: checkin.completedNewIds ?? [],
            completedReviewIds: checkin.completedReviewIds ?? [],
          };
          await saveCheckin(nextCheckin);
        }

        set({ ready: true, error: null, date, items, checkin: nextCheckin });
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
