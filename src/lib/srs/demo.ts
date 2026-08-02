// 实测脚本：验证「带最低间隔标准线的 SM-2」算法的实际表现。
// 运行：node_modules/.bin/tsx src/lib/srs/demo.ts
import { Sm2Algorithm } from "./sm2";
import { buildPlan } from "./planner";
import { getAlgorithm, DEFAULT_ALGORITHM_ID, listAlgorithms } from "./index";
import { Grade } from "./types";

const FLOOR_TABLE = [1, 2, 4, 7, 15, 30]; // 用户自定义节奏下限

function line(s = "") { console.log(s); }

/** 模拟一条词在"固定评分"下的完整复习轨迹，返回每次复习后的间隔序列 */
function trajectory(grade: Grade, maxSteps = 12) {
  const algo = new Sm2Algorithm();
  let state = algo.initialState();
  const rows: { step: number; status: string; interval: number; floorHere: number }[] = [];
  for (let i = 0; i < maxSteps; i++) {
    const r = algo.review(state, grade);
    const repIndex = r.state.reps; // 应用封底后的 reps
    const floorHere = FLOOR_TABLE[Math.min(Math.max(repIndex, 1) - 1, FLOOR_TABLE.length - 1)];
    rows.push({
      step: i + 1,
      status: r.state.status,
      interval: r.state.intervalDays,
      floorHere,
    });
    state = r.state;
    if (r.state.status === "mastered") break;
  }
  return rows;
}

function showTrajectory(title: string, grade: Grade) {
  line(`\n── ${title}（grade=${grade}）──`);
  const rows = trajectory(grade);
  let floorTriggered = 0;
  line(`步骤  状态       间隔(天)  标准线下限  判定`);
  for (const r of rows) {
    let note: string;
    if (r.status === "learning") {
      note = "学习阶梯(0/1/3天)";
    } else {
      // review / mastered：封底仅在此阶段生效
      if (r.interval < r.floorHere) {
        note = "⚠低于下限(异常)";
      } else if (r.interval === r.floorHere) {
        note = "封底生效✓";
        floorTriggered++;
      } else {
        note = "≥下限(更稀疏)";
      }
    }
    line(
      `${String(r.step).padStart(2)}    ${r.status.padEnd(8)}  ${String(r.interval).padStart(4)}     ${String(r.floorHere).padStart(4)}      ${note}`
    );
  }
  line(`间隔序列: [${rows.map((r) => r.interval).join(", ")}]`);
  line(`封底实际触发次数: ${floorTriggered}（仅 review 阶段 interval 被下限拉高才算）`);
}

line("========================================================");
line("Fiwords 记忆算法实测：SM-2（带最低间隔标准线）");
line("========================================================");

// 0. 默认算法确认
line(`\n[0] 默认算法 = "${DEFAULT_ALGORITHM_ID}"，当前已注册：`);
for (const a of listAlgorithms()) line(`    - ${a.id}: ${a.name}`);
line(`    getAlgorithm() → "${getAlgorithm().id}"`);

// 1. 完整轨迹：每次"认识"(grade2)
showTrajectory("每次评分=认识(grade2/quality4)", 2);

// 2. 完整轨迹：每次"模糊"(grade1/quality3) —— 最考验封底是否会触发
showTrajectory("每次评分=模糊(grade1/quality3)", 1);

// 3. 与用户标准线对照
line(`\n[3] 你的标准线: [${FLOOR_TABLE.join(", ")}] 天`);
line(`    说明：SM-2 天然节奏比该表更稀疏，所以封底主要作为"下限保证"；`);
line(`    若想让复习密度严格等于此表，需改用"固定阶梯算法"（扩展点已预留）。`);

// 4. 排期器实测
line(`\n[4] 排期器实测：30 词 / 每天 5 新 / 复习上限 15 / 总上限 30，假设每次"认识"`);
const plan = buildPlan({
  totalWords: 30,
  newPerDay: 5,
  reviewCapPerDay: 15,
  dailyCap: 30,
  assumeGrade: 2,
  startDate: "2026-08-02",
});
line(`    新词学完需 ${plan.daysToCoverAll} 天，排期跨度至第 ${plan.lastDayIndex} 天`);
line(`    ${"日期".padEnd(12)}${"新词".padStart(5)}${"旧词".padStart(6)}${"总".padStart(5)}  超载`);
const showDays = plan.days.filter((d) => d.total > 0).slice(0, 24);
for (const d of showDays) {
  const over = d.overCapacity ? " ⚠" : "";
  line(`    ${d.date.padEnd(12)}${String(d.newCount).padStart(5)}${String(d.reviewCount).padStart(6)}${String(d.total).padStart(5)}${over}`);
}
if (plan.warnings.length) {
  line(`    警告：${plan.warnings.slice(0, 3).join("；")}${plan.warnings.length > 3 ? " …" : ""}`);
} else {
  line(`    容量：全程未超上限 ✓`);
}

line(`\n========================================================`);
line(`结论：SM-2(标准线) 已设为默认算法，单测见 verify.ts / planner.verify.ts`);
line(`========================================================`);
