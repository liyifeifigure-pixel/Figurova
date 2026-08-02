// 排期器轻量自检（tsx 直接跑）
import { buildPlan } from "./planner";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("❌ FAIL:", msg);
    process.exitCode = 1;
  } else {
    console.log("✅ PASS:", msg);
  }
}

// 场景：100 词，每天 10 新词，复习上限 20，总上限 30
const plan = buildPlan({
  totalWords: 100,
  newPerDay: 10,
  reviewCapPerDay: 20,
  dailyCap: 30,
  assumeGrade: 2,
});

assert(plan.daysToCoverAll === 10, "100词/10每天 → 10天学完");
assert(plan.days.length >= 10, "排期至少覆盖学完天数");
assert(plan.days[0].newCount === 10, "第0天有10个新词");
assert(plan.days[0].reviewCount === 0, "第0天无旧词可复习");

let newTotal = 0;
let reviewTotal = 0;
plan.days.forEach((d) => {
  newTotal += d.newCount;
  reviewTotal += d.reviewCount;
});
assert(newTotal === 100, "新词总数=100");
assert(reviewTotal > 0, "存在旧词复习排程");

const over = plan.days.filter((d) => d.overCapacity);
assert(
  plan.days.every((d) => d.total <= plan.dailyCap || d.overCapacity),
  "超容量日已被标记",
);
console.log(`\n超载天数: ${over.length}, 警告数: ${plan.warnings.length}`);

console.log("\n示例（前 6 天）：");
plan.days.slice(0, 6).forEach((d) =>
  console.log(`  ${d.date}  新${d.newCount} 旧${d.reviewCount} 总${d.total}`),
);

console.log("\n排期自检完成。");
