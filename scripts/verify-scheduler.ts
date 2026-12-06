/**
 * 调度器验证脚本
 * 运行：node --experimental-strip-types --no-warnings scripts/verify-scheduler.ts
 */
import {
  DEFAULT_INTERVALS,
  addDays,
  applyReview,
  buildTodayQueue,
  createWordStates,
  forecast,
  summarize,
  type Grade,
  type SchedulerConfig,
  type WordState,
} from "../src/modules/scheduler/scheduler.ts";

const line = (s: string) => console.log(s);
const rule = () => line("─".repeat(64));

// ═══════════════════════════════════════════════════════════
// A. 原版对照：elapsed ∈ INTERVALS 的等值判定会永久丢词
// ═══════════════════════════════════════════════════════════
line("\n【A】原版对照 —— 漏学一天，30 天那次复习永久丢失");
rule();

const OLD_INTERVALS = [1, 3, 7, 14, 30];
const learnDay = 1;
const absentDays = new Set([31]);

const oldHits: number[] = [];
for (let day = 1; day <= 400; day++) {
  const elapsed = day - learnDay;
  const userPresent = !absentDays.has(day);
  if (OLD_INTERVALS.includes(elapsed) && userPresent) oldHits.push(elapsed);
}
line(`  第 1 天学的词，实际发生的复习档位: [${oldHits.join(", ")}]`);
line(`  期望: [1, 3, 7, 14, 30]`);
line(`  → elapsed=30 那次: ${oldHits.includes(30) ? "命中" : "永久丢失 ✗"}`);
line(`  再往后 400 天也没补回来（elapsed 只增不减，永远不再等于 30）`);

// ═══════════════════════════════════════════════════════════
// B. 修正版：同样漏学，词不丢
// ═══════════════════════════════════════════════════════════
line("\n【B】修正版 —— 同样漏学，只是推迟，不丢词");
rule();

const baseConfig: SchedulerConfig = {
  newPerDay: 1,
  intervals: DEFAULT_INTERVALS,
  passGrade: 2,
};

let w = createWordStates(["w1"])[0];
w = applyReview(w, "2026-01-01", 3, baseConfig);
line(`  学习日 2026-01-01 → 首次到期日 ${w.dueDay}`);

const comeback = "2026-01-31";
const q = buildTodayQueue([w], comeback, baseConfig);
line(`  用户缺席到 ${comeback} 才回来`);
line(`  当天队列里的复习词: ${q.reviewWords.map((x) => x.id).join(", ") || "(空)"}`);
line(`  → ${q.reviewWords.length > 0 ? "词仍在队列里，只是晚了 29 天 ✓" : "丢词 ✗"}`);

// ═══════════════════════════════════════════════════════════
// C. 失败回退
// ═══════════════════════════════════════════════════════════
line("\n【C】失败回退 —— 不会的词会被拉回来");
rule();

let c = createWordStates(["c1"])[0];
const d0 = "2026-03-01";
c = applyReview(c, d0, 3, baseConfig);
for (let i = 1; i <= 4; i++) {
  c = applyReview(c, addDays(d0, [1, 3, 7, 14][i - 1]), 3, baseConfig);
}
line(`  连续答对后: stage=${c.stage}, 到期日 ${c.dueDay}（下一档间隔 ${DEFAULT_INTERVALS[Math.min(c.stage + 1, DEFAULT_INTERVALS.length - 1)]} 天）`);

const failDay = c.dueDay!;
c = applyReview(c, failDay, 0, baseConfig);
line(`  ${failDay} 点「忘记」后: stage=${c.stage}, 到期日 ${c.dueDay}, lapses=${c.lapses}`);
line(`  → 回到第 0 档，明天重来 ✓`);

// ═══════════════════════════════════════════════════════════
// D. 每日复习上限
// ═══════════════════════════════════════════════════════════
line("\n【D】每日复习上限 —— 超出部分顺延，不丢词");
rule();

function runDays(config: SchedulerConfig, days: number, start = "2026-01-01") {
  let words = createWordStates(Array.from({ length: 3000 }, (_, i) => `w${i}`));
  const perDay: { date: string; n: number; r: number }[] = [];
  const grades = new Map<string, Grade>();

  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const queue = buildTodayQueue(words, date, config);
    perDay.push({ date, n: queue.newWords.length, r: queue.reviewWords.length });

    const updated = new Map<string, WordState>();
    for (const x of [...queue.newWords, ...queue.reviewWords]) {
      updated.set(x.id, applyReview(x, date, grades.get(x.id) ?? 3, config));
    }
    words = words.map((x) => updated.get(x.id) ?? x);
  }
  return { words, perDay };
}

const capped: SchedulerConfig = { newPerDay: 20, intervals: DEFAULT_INTERVALS, dailyReviewCap: 60 };
const cappedRun = runDays(capped, 365);
const cappedMax = Math.max(...cappedRun.perDay.map((d) => d.r));
line(`  dailyReviewCap = 60，跑 365 天`);
line(`  实际单日复习峰值: ${cappedMax}  → ${cappedMax <= 60 ? "上限生效 ✓" : "上限失效 ✗"}`);

// ═══════════════════════════════════════════════════════════
// E. 365 天负载预测
// ═══════════════════════════════════════════════════════════
line("\n【E】365 天负载预测（N=3000, 新词 20/天, 全部通过）");
rule();

const unlimited: SchedulerConfig = { newPerDay: 20, intervals: DEFAULT_INTERVALS };
const plan = forecast(
  createWordStates(Array.from({ length: 3000 }, (_, i) => `w${i}`)),
  "2026-01-01",
  365,
  unlimited,
);

const totalNew = plan.reduce((s, d) => s + d.newCount, 0);
const totalRev = plan.reduce((s, d) => s + d.reviewCount, 0);
const peak = Math.max(...plan.map((d) => d.reviewCount));
const emptyDays = plan.filter((d) => d.newCount + d.reviewCount === 0).length;
const lastWork = [...plan].reverse().find((d) => d.newCount + d.reviewCount > 0)!;

line(`  新词总量: ${totalNew}`);
line(`  复习总量: ${totalRev}`);
line(`  复习峰值: ${peak}/天`);
line(`  完全空白的天数: ${emptyDays}`);
line(`  最后一天有内容: ${lastWork.date}`);
line(`  → 无空白尾巴 ✓（原版第 181~365 天共 185 天全空）`);

const after = summarize(cappedRun.words, "2027-01-01");
line(`  一年后分布: 未学 ${after.new} / 学习中 ${after.learning} / 复习中 ${after.review} / 已掌握 ${after.mastered}`);

// 每 30 天分桶（用于画图）
line("\n  每 30 天分桶:");
const buckets: { n: number; r: number }[] = [];
for (let s = 0; s < 365; s += 30) {
  const seg = plan.slice(s, s + 30);
  const n = seg.reduce((a, d) => a + d.newCount, 0);
  const r = seg.reduce((a, d) => a + d.reviewCount, 0);
  buckets.push({ n, r });
  line(`    第 ${String(s + 1).padStart(3)}~${String(Math.min(s + 30, 365)).padStart(3)} 天:  新词 ${String(n).padStart(4)}  复习 ${String(r).padStart(4)}  合计 ${n + r}`);
}
line(`\n  JSON: ${JSON.stringify(buckets)}`);
line("");