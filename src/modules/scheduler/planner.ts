/**
 * 学习排期器（planner）
 *
 * 这里【不重新发明算法】—— 记忆节奏完全由 scheduler.ts 的间隔模型决定。
 * planner 只做两件事：
 *   1. 把「用户选的高强度天数」翻译成每日新词量，并从间隔模型推出低强度阶段长度；
 *   2. 顺着 scheduler 的 buildTodayQueue / applyReview 逐日推演，产出一张日程表。
 *
 * 阶段定义：
 *   高强度阶段 = 集中引入新词的天数（用户选），每天推 newPerDay 个新词
 *   低强度阶段 = 新词引入完后，纯复习巩固的天数（由间隔链推出，与词数无关）
 *   总天数     = 高强度 + 低强度
 *
 * 例：默认间隔 [1,3,7,14,30,60,120,240] 时，
 *     低强度 = 1+3+7+14+30+60+120 = 235 天（最后一档 240 是长期维护，不计入阶段）
 */

import {
  DEFAULT_INTERVALS,
  addDays,
  applyReview,
  buildTodayQueue,
  todayStr,
  type Grade,
  type SchedulerConfig,
  type WordState,
} from "./scheduler";

export type PlanPhase = "high" | "low";

export interface PhaseEstimate {
  /** 高强度阶段：集中引入新词的天数（用户选择，已按词数收敛） */
  highDays: number;
  /** 低强度阶段：新词引入完后纯复习的天数（由间隔模型推出） */
  lowDays: number;
  /** 高强度 + 低强度 */
  totalDays: number;
  /** 为在 highDays 内学完所需的新词/天 */
  newPerDay: number;
  totalWords: number;
}

/**
 * 低强度阶段长度 = 间隔链中「除长期维护档以外的所有档位」之和。
 *
 * 一个词从首次学习到进入长期维护（mastered），要依次走完 intervals[0..n-2]；
 * 把这些间隔加起来，就是最后一个新词引入后仍需复习的天数。
 * 最后一档（默认 240 天）代表长期维护，永不结束，所以不算进「阶段」。
 */
export function lowIntensityDays(config: SchedulerConfig): number {
  const intervals = config.intervals.length
    ? [...config.intervals].sort((a, b) => a - b)
    : DEFAULT_INTERVALS;
  return intervals.slice(0, -1).reduce((sum, d) => sum + d, 0);
}

/**
 * 由词数与高强度天数推导两个阶段的长度。
 *
 * highDays 会被收敛到 [1, totalWords]：既不能为 0，也不该超过词数
 * （否则会出现「空的高强度日」，语义上说不通）。
 */
export function estimatePhases(
  totalWords: number,
  highDays: number,
  config: SchedulerConfig,
): PhaseEstimate {
  const total = Math.max(0, Math.floor(totalWords));
  const cap = Math.max(1, total);
  const high = Math.min(Math.max(1, Math.floor(highDays) || 1), cap);
  const newPerDay = Math.max(1, Math.ceil(total / high));
  const low = lowIntensityDays(config);

  return {
    highDays: high,
    lowDays: low,
    totalDays: high + low,
    newPerDay,
    totalWords: total,
  };
}

export interface PlanDay {
  date: string;
  /** 从 0 开始的第几天 */
  dayIndex: number;
  phase: PlanPhase;
  newWordIds: string[];
  reviewWordIds: string[];
  newCount: number;
  reviewCount: number;
  total: number;
}

export interface StudyPlan {
  /** 一张日程表归属一本词库 */
  wordbookId: string;
  startDate: string;
  highDays: number;
  lowDays: number;
  totalDays: number;
  newPerDay: number;
  totalWords: number;
  days: PlanDay[];
  createdAt: string;
}

export interface BuildPlanOptions {
  wordbookId: string;
  /** 需要纳入日程的词（通常已剔除「在别的词库里学过」的归一化重复词） */
  wordIds: string[];
  /** 用户选择的高强度天数 */
  highDays: number;
  startDate?: string;
  /** 推演时的假设评分，默认 3（秒懂）—— 得到的是最乐观下界 */
  assumeGrade?: Grade;
}

/**
 * 生成日程表。
 *
 * 逐日调用 buildTodayQueue 取当天的新词与到期复习词，再用 applyReview
 * 把当天结果写回状态，如此推进。因为完全复用 scheduler 的原语，
 * 排期结果与实际学习时的调度行为天然一致（不会出现「表上排了、实际没排」）。
 *
 * 长度是【推演出来的】而不是写死的：一直排到所有词都进入长期维护（mastered）为止。
 * 掌握之后的 240 天维护复习属于长期保持，不算进这两阶段，也不写进本表。
 * 默认不限复习上限时，低强度阶段恰好等于间隔链之和（235 天）；
 * 一旦设了每日复习上限，积压会把窗口自然拉长，而不是把复习挤掉。
 */
export function buildStudyPlan(opts: BuildPlanOptions, config: SchedulerConfig): StudyPlan {
  const startDate = opts.startDate ?? todayStr();
  const est = estimatePhases(opts.wordIds.length, opts.highDays, config);
  const grade: Grade = opts.assumeGrade ?? 3;

  // 用 highDays 反推每日新词量，覆盖 config 里全局的 newPerDay
  const cfg: SchedulerConfig = { ...config, newPerDay: est.newPerDay };

  const states: WordState[] = opts.wordIds.map((id) => ({
    id,
    learnDay: null,
    stage: 0,
    dueDay: null,
    reps: 0,
    lapses: 0,
    status: "new",
  }));
  const byId = new Map(states.map((w) => [w.id, w]));

  const days: PlanDay[] = [];
  // 安全上限：正常情况远用不到，只为兜住病态配置（如极小复习上限）导致的死循环
  const maxDays = Math.max(est.totalDays + 730, 1500);
  let highDays = 0;

  for (let i = 0; i < maxDays; i++) {
    // 已进入长期维护的词退出排期 —— 它们的 240 天维护不属于这两阶段
    const active = [...byId.values()].filter((w) => w.status !== "mastered");
    if (active.length === 0) break;

    const date = addDays(startDate, i);
    const queue = buildTodayQueue(active, date, cfg);
    const introducing = queue.newWords.length > 0;
    if (introducing) highDays += 1;

    const newWordIds = queue.newWords.map((w) => w.id);
    const reviewWordIds = queue.reviewWords.map((w) => w.id);

    days.push({
      date,
      dayIndex: i,
      phase: introducing ? "high" : "low",
      newWordIds,
      reviewWordIds,
      newCount: newWordIds.length,
      reviewCount: reviewWordIds.length,
      total: newWordIds.length + reviewWordIds.length,
    });

    // 当天完成的词算出新状态；超上限被顺延的词已在 buildTodayQueue 里就地改过 dueDay
    for (const w of [...queue.newWords, ...queue.reviewWords]) {
      byId.set(w.id, applyReview(w, date, grade, cfg));
    }
  }

  const lowDays = days.length - highDays;

  return {
    wordbookId: opts.wordbookId,
    startDate,
    highDays,
    lowDays,
    totalDays: days.length,
    newPerDay: est.newPerDay,
    totalWords: est.totalWords,
    days,
    createdAt: new Date().toISOString(),
  };
}