/**
 * 固定间隔复习调度器（修正版）
 *
 * 相比原始伪代码修掉了四个问题：
 *   1. 到期判定从「等值」改成「阈值 + 阶段指针」—— 漏学一天不再永久丢词
 *   2. 以【实际】学习/复习日为锚点，而不是计划日历 —— 漏学不再让整张表失准
 *   3. 间隔尾部补长间隔（60/120/240），词永远不会被丢弃
 *   4. 支持每日复习上限，超出部分顺延到次日而不是丢掉
 *
 * 零依赖，可单独拷走。
 */

export type Grade = 0 | 1 | 2 | 3;
export type WordStatus = "new" | "learning" | "review" | "mastered";

export interface SchedulerConfig {
  /** 每日新词数量 */
  newPerDay: number;
  /** 递增的复习间隔（天）。最后一项是长期维护间隔，词永远不会被丢弃 */
  intervals: number[];
  /** 每日复习上限；0 或省略表示不限。超出部分顺延到次日，不丢词 */
  dailyReviewCap?: number;
  /** 判定为「通过」的最低评分：0=忘记 1=模糊 2=认识 3=秒懂 */
  passGrade?: Grade;
  /**
   * 按评分缩放间隔的倍率（可选）。传了才启用自适应。
   * 不传 = 纯固定间隔，行为完全可预测。
   */
  gradeMultipliers?: Partial<Record<Grade, number>>;
}

export interface WordState {
  id: string;
  /** 实际首次学习日（YYYY-MM-DD）；null 表示还没学过 */
  learnDay: string | null;
  /** 当前处在 intervals 的第几档。首次学习后为 0 */
  stage: number;
  /** 下次到期日；null 表示还没学 */
  dueDay: string | null;
  reps: number;
  lapses: number;
  status: WordStatus;
}

export interface TodayQueue {
  date: string;
  newWords: WordState[];
  reviewWords: WordState[];
  /** 因为超过每日上限而本轮没排进来的词（dueDay 不变，明天仍会到期） */
  deferred: WordState[];
  /** 是否还有没学过的新词。用它代替原来的「纯复习」标签 */
  hasNewRemaining: boolean;
}

export interface ForecastDay {
  date: string;
  newCount: number;
  reviewCount: number;
}

/**
 * 默认间隔。尾部 60/120/240 是相对原版新增的：
 * 原版 [1,3,7,14,30] 意味着每个词第 30 天后永久消失。
 */
export const DEFAULT_INTERVALS = [1, 3, 7, 14, 30, 60, 120, 240];

/** 启用自适应时的默认倍率 */
export const DEFAULT_GRADE_MULTIPLIERS: Record<Grade, number> = {
  0: 0, // 忘记：走失败分支，不看倍率
  1: 0.6, // 模糊：缩短
  2: 1, // 认识：不变
  3: 1.3, // 秒懂：拉长
};

export const DEFAULT_CONFIG: SchedulerConfig = {
  newPerDay: 20,
  intervals: DEFAULT_INTERVALS,
  dailyReviewCap: 0,
  passGrade: 2,
};

// ── 日期工具（本地时区安全，禁止用 toISOString 取「今天」） ──

function pad2(n: number): string {
  return n < 10 ? "0" + n : "" + n;
}

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function addDays(base: string, offset: number): string {
  const [y, m, d] = base.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offset);
  return toDateStr(dt);
}

export function todayStr(): string {
  return toDateStr(new Date());
}

// ── 状态构造 ──

export function createWordState(id: string): WordState {
  return { id, learnDay: null, stage: 0, dueDay: null, reps: 0, lapses: 0, status: "new" };
}

export function createWordStates(ids: string[]): WordState[] {
  return ids.map(createWordState);
}

function normalize(config: SchedulerConfig): Required<Omit<SchedulerConfig, "gradeMultipliers">> & {
  gradeMultipliers?: Partial<Record<Grade, number>>;
} {
  const intervals = config.intervals.length ? config.intervals : DEFAULT_INTERVALS;
  return {
    newPerDay: Math.max(1, config.newPerDay),
    intervals: [...intervals].sort((a, b) => a - b),
    dailyReviewCap: config.dailyReviewCap ?? 0,
    passGrade: config.passGrade ?? 2,
    gradeMultipliers: config.gradeMultipliers,
  };
}

/** FNV-1a：把日期串转成 32 位种子 */
function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 按种子洗牌（mulberry32 + Fisher-Yates，不改原数组） */
function shuffleBySeed<T>(list: readonly T[], seed: number): T[] {
  const out = [...list];
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ── ① 组今天的队列 ──

/**
 * 组出某一天该学的新词和该复习的词。
 *
 * 超过 dailyReviewCap 的复习词本轮不排，dueDay 不动 —— 明天依旧到期，
 * 按 dueDay 升序优先排最久的，所以不会丢词，也不需要"顺延写库"。
 */
export function buildTodayQueue(
  words: WordState[],
  date: string,
  config: SchedulerConfig,
  /** 今天还能学几个新词：默认取 newPerDay；断点续学时传剩余配额 */
  newWordLimit?: number,
): TodayQueue {
  const cfg = normalize(config);
  const limit = Math.max(0, Math.min(cfg.newPerDay, newWordLimit ?? cfg.newPerDay));

  // ① 新词：从未学过的池子里按日期种子随机抽今天的配额。
  //    之前只打乱了「先学哪个」，取词仍按词库顺序取前 N 个 —— 集合还是 ab 开头那一段，
  //    连着一周都在词库开头的字母里打转。现在整池洗牌后再取，选词本身也是随机的。
  const newPool: WordState[] = [];
  for (const w of words) {
    if (w.learnDay === null) newPool.push(w);
  }
  const newWords = shuffleBySeed(newPool, hashSeed(date)).slice(0, limit);

  // ② 复习：已学过且已到期（dueDay <= date）。
  //    这里是阈值判定，不是等值 —— 漏学几天也照样命中，只是晚了。
  const due = words
    .filter((w) => w.learnDay !== null && w.dueDay !== null && w.dueDay <= date)
    .sort((a, b) => {
      if (a.dueDay === b.dueDay) return 0;
      return a.dueDay! < b.dueDay! ? -1 : 1;
    });

  // ③ 超出每日上限的部分本轮不排：dueDay 保持不动，明天仍然满足 dueDay <= date，
  //    自然会重新进入到期队列。不在这里改 dueDay —— 改了却没落库的话"顺延"是假的，
  //    而且会让人误以为这些词已经排过。
  let reviewWords = due;
  let deferred: WordState[] = [];
  if (cfg.dailyReviewCap > 0 && due.length > cfg.dailyReviewCap) {
    reviewWords = due.slice(0, cfg.dailyReviewCap);
    deferred = due.slice(cfg.dailyReviewCap);
  }

  return {
    date,
    newWords,
    reviewWords,
    deferred,
    hasNewRemaining: words.some((w) => w.learnDay === null),
  };
}

// ── ② 提交一次复习结果 ──

/**
 * 把一次学习/复习的结果写回状态，返回新状态（不修改入参）。
 *
 * - 首次学习：不看评分，直接进入第 0 档，次日复习
 * - 通过：推进一档，按新档位间隔排期
 * - 失败：回到第 0 档，明天重来（这就是原版缺失的能力）
 * - 到最后一档仍通过：停在最后一档，按长间隔持续维护，永不丢弃
 */
export function applyReview(
  word: WordState,
  date: string,
  grade: Grade,
  config: SchedulerConfig,
): WordState {
  const cfg = normalize(config);
  const lastStage = cfg.intervals.length - 1;

  // 首次学习：不管评分如何，都从第一档起步
  if (word.learnDay === null) {
    return {
      ...word,
      learnDay: date,
      stage: 0,
      status: "learning",
      reps: 1,
      dueDay: addDays(date, cfg.intervals[0]),
    };
  }

  const reps = word.reps + 1;

  // 失败：回到第一档。原版没有这个分支，导致「越不会的词被拉得越开」
  if (grade < cfg.passGrade) {
    return {
      ...word,
      stage: 0,
      reps,
      lapses: word.lapses + 1,
      status: "learning",
      dueDay: addDays(date, cfg.intervals[0]),
    };
  }

  // 通过：推进一档，封顶在最后一档
  const stage = Math.min(word.stage + 1, lastStage);
  let days = cfg.intervals[stage];

  if (cfg.gradeMultipliers) {
    const factor = cfg.gradeMultipliers[grade];
    if (typeof factor === "number") {
      days = Math.max(1, Math.round(days * factor));
    }
  }

  return {
    ...word,
    stage,
    reps,
    status: stage >= lastStage ? "mastered" : "review",
    dueDay: addDays(date, days),
  };
}

// ── ③ 批量提交一天 ──

export interface DayResult {
  queue: TodayQueue;
  /** wordId -> 新状态 */
  updated: Map<string, WordState>;
}

/**
 * 把一整天的学习结果一次性算完。
 * grades 里没有的 wordId 按「通过」处理（用户没单独标就当作会）。
 */
export function commitDay(
  words: WordState[],
  date: string,
  grades: Map<string, Grade>,
  config: SchedulerConfig,
): DayResult {
  const cfg = normalize(config);
  const queue = buildTodayQueue(words, date, cfg);
  const updated = new Map<string, WordState>();

  for (const w of queue.newWords) {
    const grade = grades.get(w.id) ?? 3;
    updated.set(w.id, applyReview(w, date, grade, cfg));
  }
  for (const w of queue.reviewWords) {
    const grade = grades.get(w.id) ?? 3;
    updated.set(w.id, applyReview(w, date, grade, cfg));
  }

  return { queue, updated };
}

// ── ④ 未来负载预测（保留原版「提前看到排期」的优点） ──

/**
 * 从 fromDate 起往后推 days 天，假设每天都按时完成、且全部通过，
 * 返回每天的新词数与复习数。
 *
 * 这是【预测】不是【排期】：真实执行仍以实际完成日为锚点。
 * 因为它假设全部通过，所以是乐观下界；实际负载只会更高（失败会加复习）。
 */
export function forecast(
  words: WordState[],
  fromDate: string,
  days: number,
  config: SchedulerConfig,
  assumeGrade: Grade = 3,
): ForecastDay[] {
  const cfg = normalize(config);
  const sim = new Map<string, WordState>(words.map((w) => [w.id, { ...w }]));
  const out: ForecastDay[] = [];

  for (let i = 0; i < days; i++) {
    const date = addDays(fromDate, i);
    const queue = buildTodayQueue([...sim.values()], date, cfg);

    out.push({ date, newCount: queue.newWords.length, reviewCount: queue.reviewWords.length });

    for (const w of [...queue.newWords, ...queue.reviewWords]) {
      sim.set(w.id, applyReview(w, date, assumeGrade, cfg));
    }
  }

  return out;
}

// ── ⑤ 统计 ──

export interface SchedulerStats {
  total: number;
  new: number;
  learning: number;
  review: number;
  mastered: number;
  /** 已到期待复习的词数 */
  due: number;
}

export function summarize(words: WordState[], date: string): SchedulerStats {
  const stats: SchedulerStats = {
    total: words.length,
    new: 0,
    learning: 0,
    review: 0,
    mastered: 0,
    due: 0,
  };

  for (const w of words) {
    if (w.learnDay === null) stats.new += 1;
    else if (w.status === "learning") stats.learning += 1;
    else if (w.status === "mastered") stats.mastered += 1;
    else stats.review += 1;

    if (w.learnDay !== null && w.dueDay !== null && w.dueDay <= date) stats.due += 1;
  }

  return stats;
}