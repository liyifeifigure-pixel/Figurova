// SM-2 轻量自检（用 tsx 直接跑：node_modules/.bin/tsx src/lib/srs/verify.ts）
// 不依赖任何运行时框架，纯逻辑校验，契合"本地/开源可验证"。
import { getAlgorithm } from "./index";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("❌ FAIL:", msg);
    process.exitCode = 1;
  } else {
    console.log("✅ PASS:", msg);
  }
}

const algo = getAlgorithm("sm2");

// 1. 新词"秒懂"应直接进 review，间隔 6 天
let s = algo.initialState();
let r = algo.review(s, 3);
assert(r.state.status === "review" && r.state.intervalDays === 6, "新词秒懂 → review / 6天");
assert(r.correct === true, "秒懂判定为正确回忆");

// 2. 连续秒懂，间隔应稳步拉长，最终 mastered
let st = r.state;
for (let i = 0; i < 8; i++) {
  st = algo.review(st, 3).state;
}
assert(st.status === "mastered", "连续正确后应掌握");
assert(st.intervalDays >= 60, "掌握时间隔 >= 60天");

// 3. 复习期"忘记"应回到学习阶段并当天重排
let r2 = algo.review(st, 0);
assert(r2.requeueToday === true, "复习期忘记 → 当天重排");
assert(r2.state.status === "learning", "复习期忘记 → 回到 learning");

// 4. 学习阶段"模糊"(grade1)应推进阶梯，不毕业
let s3 = algo.initialState();
let r3 = algo.review(s3, 1); // 0天
let r4 = algo.review(r3.state, 1); // 3天
assert(r4.state.status === "learning" && r4.state.intervalDays === 3, "两次模糊 → learning / 3天");
let r5 = algo.review(r4.state, 1); // 3天 → 走完阶梯进 review
assert(r5.state.status === "review", "走完学习阶梯 → review");

// 5. 预览四档间隔标签齐全
const preview = algo.previewIntervals(s3);
assert(preview.length === 4, "预览应包含四档评分");

// 6. 最低复习间隔标准线：连续"认识"复习，间隔不应低于 [1,2,4,7,15,30]
const floor = [1, 2, 4, 7, 15, 30];
let sr = algo.initialState();
for (let i = 0; i < 3; i++) sr = algo.review(sr, 2).state; // 走完学习阶段进 review
let repN = 1;
let cur = sr;
for (let i = 0; i < 6; i++) {
  const out = algo.review(cur, 2);
  const lower = floor[Math.min(repN - 1, floor.length - 1)];
  assert(
    out.state.intervalDays >= lower,
    `第${repN}次复习间隔 >= 标准线 ${lower}天 (实际 ${out.state.intervalDays}天)`
  );
  cur = out.state;
  repN++;
}

console.log("\nSM-2 自检完成。");
