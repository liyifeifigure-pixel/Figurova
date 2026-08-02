// 学习排期器（Scheduler）
// 依据：词库总词数、每日新词量、复习容量、遗忘规律（SM-2 间隔模型），
// 生成"每天学哪些新词 + 复习哪些旧词"的日程表。
//
// 设计要点：
// - 新词按 newPerDay 顺序摊到每天。
// - 每条词从学习日起，按 SM-2 间隔模型推演出未来若干复习日（直到掌握或超出视野）。
// - 每日总量受 dailyCap（新+旧）与 reviewCap（仅旧）约束；超额旧词软顺延到近期空位。
// - 纯函数、零依赖、可离线、可测试，契合本地优先与开源可扩展理念。

import { Grade, GRADES, WordStatus } from "./types";
import { addDays, todayStr } from "../date";

const LEARNING_STEPS = [0, 1, 3];
const MASTERED_INTERVAL = 60;
const MIN_EASE = 1.3;
/** 最低复习间隔标准线（用户自定义节奏）：第 N 次成功复习的间隔下限（天） */
const FLOOR_TABLE = [1, 2, 4, 7, 15, 30];
function floorInterval(repIndex: number): number {
  const i = Math.min(Math.max(repIndex, 1) - 1, FLOOR_TABLE.length - 1);
  return FLOOR_TABLE[i];
}

interface StepState {
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  status: WordStatus;
}

interface StepOut extends StepState {
  dueOffset: number; // 下次出现相对"当前处理日"的天数偏移
  requeue: boolean;
}

/** 单条词、单步的 SM-2 递推（日期无关，输出相对偏移） */
function stepSim(cur: StepState, grade: Grade): StepOut {
  const quality = GRADES.find((g) => g.value === grade)!.quality;
  const correct = quality >= 3;
  let { ease, intervalDays, reps, lapses, status } = cur;
  let dueOffset: number;
  let requeue = false;

  if (status === "new" || status === "learning") {
    if (!correct) {
      reps = 0;
      intervalDays = 0;
      dueOffset = 0;
      requeue = true;
      lapses++;
      status = "learning";
    } else if (grade === 3) {
      // 秒懂：直接毕业进复习期
      status = "review";
      reps = 1;
      intervalDays = 6;
      dueOffset = 6;
    } else {
      const idx = Math.min(reps, LEARNING_STEPS.length - 1);
      const nextStep = LEARNING_STEPS[Math.min(idx + 1, LEARNING_STEPS.length - 1)];
      intervalDays = nextStep;
      dueOffset = nextStep;
      reps++;
      if (reps >= LEARNING_STEPS.length) {
        status = "review";
        reps = 1;
        intervalDays = 6;
        dueOffset = 6;
      } else {
        status = "learning";
      }
    }
  } else {
    // review / mastered
    if (!correct) {
      ease = Math.max(MIN_EASE, ease - 0.2);
      lapses++;
      reps = 0;
      intervalDays = 0;
      dueOffset = 0;
      status = "learning";
      requeue = true;
    } else {
      ease = Math.max(MIN_EASE, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
      if (reps <= 1) intervalDays = reps === 0 ? 1 : 6;
      else intervalDays = Math.round(intervalDays * ease);
      intervalDays = Math.max(intervalDays, floorInterval(reps)); // 最低间隔标准线
      reps++;
      dueOffset = intervalDays;
      status = intervalDays >= MASTERED_INTERVAL ? "mastered" : "review";
    }
  }

  return { ease, intervalDays, reps, lapses, status, dueOffset, requeue };
}

/** 推演一条词从 learnDay 起的全部复习日（绝对 dayOffset，相对排期起点） */
function simulateWord(learnDay: number, grade: Grade, horizon: number): number[] {
  let cur: StepState = { ease: 2.5, intervalDays: 0, reps: 0, lapses: 0, status: "new" };
  let day = learnDay;
  const out: number[] = [];
  let guard = 0;
  while (guard++ < 40) {
    const n = stepSim(cur, grade);
    cur = { ease: n.ease, intervalDays: n.intervalDays, reps: n.reps, lapses: n.lapses, status: n.status };
    const reviewDay = day + n.dueOffset;
    if (reviewDay > learnDay && reviewDay <= learnDay + horizon) out.push(reviewDay);
    if (n.status === "mastered" && n.intervalDays >= MASTERED_INTERVAL) break;
    day = reviewDay;
    if (n.dueOffset <= 0 && guard > 30) break; // 安全退出（极端低分输入）
  }
  return out;
}

export interface PlanInput {
  /** 词库总词数 */
  totalWords: number;
  /** 每日新词目标 */
  newPerDay: number;
  /** 每日复习上限（仅旧词），可选 */
  reviewCapPerDay?: number;
  /** 每日总上限（新+旧），默认 newPerDay + reviewCap */
  dailyCap?: number;
  /** 起始日期 YYYY-MM-DD，默认今天 */
  startDate?: string;
  /** 模拟时假设每次评分（默认 2=认识） */
  assumeGrade?: Grade;
  /** 每条词模拟复习的视野天数，默认 180 */
  horizonDays?: number;
  /** 排期最大天数，默认 365 */
  maxDays?: number;
  /** 复习顺延容忍窗口（天），默认 3 */
  graceDays?: number;
}

export interface DayPlan {
  date: string;
  dayIndex: number;
  newWords: number[];
  reviewWords: number[];
  newCount: number;
  reviewCount: number;
  total: number;
  overCapacity: boolean;
}

export interface StudyPlan {
  startDate: string;
  days: DayPlan[];
  totalWords: number;
  newPerDay: number;
  reviewCapPerDay?: number;
  dailyCap: number;
  daysToCoverAll: number;
  lastDayIndex: number;
  warnings: string[];
}

/**
 * 生成学习排期表。
 */
export function buildPlan(input: PlanInput): StudyPlan {
  const totalWords = Math.max(0, Math.floor(input.totalWords));
  const newPerDay = Math.max(1, Math.floor(input.newPerDay));
  const reviewCap = input.reviewCapPerDay;
  const dailyCap = input.dailyCap ?? newPerDay + (reviewCap ?? Number.POSITIVE_INFINITY);
  const startDate = input.startDate ?? todayStr();
  const grade: Grade = input.assumeGrade ?? 2;
  const horizon = input.horizonDays ?? 180;
  const maxDays = input.maxDays ?? 365;
  const grace = input.graceDays ?? 3;

  const newByDay = new Map<number, number[]>();
  const reviewByDay = new Map<number, number[]>();

  // 1. 新词分配 + 每条词的复习序列
  for (let i = 0; i < totalWords; i++) {
    const learnDay = Math.floor(i / newPerDay);
    if (!newByDay.has(learnDay)) newByDay.set(learnDay, []);
    newByDay.get(learnDay)!.push(i);
    for (const rd of simulateWord(learnDay, grade, horizon)) {
      if (!reviewByDay.has(rd)) reviewByDay.set(rd, []);
      reviewByDay.get(rd)!.push(i);
    }
  }

  // 2. 容量约束：超额旧词软顺延到近期空位
  const warnings: string[] = [];
  const allDays = Array.from(new Set([...newByDay.keys(), ...reviewByDay.keys()]))
    .filter((d) => d <= maxDays)
    .sort((a, b) => a - b);

  for (const day of allDays) {
    const newCnt = newByDay.get(day)?.length ?? 0;
    let reviews = reviewByDay.get(day) ?? [];
    const roomForReview = Math.max(0, dailyCap - newCnt);
    const reviewLimit = reviewCap != null ? Math.min(roomForReview, reviewCap) : roomForReview;

    if (reviews.length > reviewLimit) {
      const overflow = reviews.splice(reviewLimit);
      let placedAny = false;
      for (const w of overflow) {
        let placed = false;
        for (let nd = day + 1; nd <= Math.min(day + grace, maxDays); nd++) {
          const nc = newByDay.get(nd)?.length ?? 0;
          const rc = reviewByDay.get(nd)?.length ?? 0;
          const room = reviewCap != null ? Math.min(Math.max(0, dailyCap - nc), reviewCap) : Math.max(0, dailyCap - nc);
          if (rc < room) {
            if (!reviewByDay.has(nd)) reviewByDay.set(nd, []);
            reviewByDay.get(nd)!.push(w);
            placed = true;
            placedAny = true;
            break;
          }
        }
        if (!placed) {
          reviews.push(w); // 放回原日，标记超载
          warnings.push(`第 ${day} 天复习超容量（dailyCap=${dailyCap}, 新词=${newCnt}）`);
        }
      }
      if (placedAny) reviewByDay.set(day, reviews);
    }
  }

  // 3. 汇总输出
  const lastDay = allDays.length ? allDays[allDays.length - 1] : 0;
  const days: DayPlan[] = [];
  for (let d = 0; d <= lastDay; d++) {
    const nw = newByDay.get(d) ?? [];
    const rw = reviewByDay.get(d) ?? [];
    const total = nw.length + rw.length;
    const over = total > dailyCap || (reviewCap != null && rw.length > reviewCap);
    days.push({
      date: addDays(startDate, d),
      dayIndex: d,
      newWords: nw,
      reviewWords: rw,
      newCount: nw.length,
      reviewCount: rw.length,
      total,
      overCapacity: over,
    });
  }

  return {
    startDate,
    days,
    totalWords,
    newPerDay,
    reviewCapPerDay: reviewCap,
    dailyCap,
    daysToCoverAll: Math.ceil(totalWords / newPerDay),
    lastDayIndex: lastDay,
    warnings,
  };
}
