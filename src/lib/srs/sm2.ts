// SM-2 记忆算法实现（SuperMemo 2，1985）
// 理论依据：遗忘曲线 + 间隔重复 + 主动回忆质量反馈。
import { GRADES, Grade, SrsAlgorithm, SrsState, SrsResult, IntervalPreview } from "./types";
import { todayStr, diffDays } from "../date";

export { todayStr, diffDays };

/** 学习阶段阶梯（天）：当天 → 1天 → 3天，走完进入复习期 */
const LEARNING_STEPS_DAYS = [0, 1, 3];
/** 间隔达到该天数视为"已掌握" */
const MASTERED_INTERVAL = 60;
/** 最小难度系数 */
const MIN_EASE = 1.3;
/** 最低复习间隔标准线（用户自定义节奏）：第 N 次成功复习的间隔下限（天） */
const FLOOR_TABLE = [1, 2, 4, 7, 15, 30];
function floorInterval(repIndex: number): number {
  const i = Math.min(Math.max(repIndex, 1) - 1, FLOOR_TABLE.length - 1);
  return FLOOR_TABLE[i];
}

function qualityOf(grade: Grade): number {
  return GRADES.find((g) => g.value === grade)!.quality;
}

/**
 * SM-2 算法。
 * - 新词/学习阶段：按 LEARNING_STEPS_DAYS 阶梯推进；"秒懂"直接毕业进复习期。
 * - 复习阶段：依据回忆质量调整 ease，间隔 = 上间隔 × ease（首次 1/6 天）。
 * - 遗忘（quality<3）：ease 下降，回到学习阶段当天重排。
 */
export class Sm2Algorithm implements SrsAlgorithm {
  id = "sm2";
  name = "SM-2（艾宾浩斯间隔重复）";
  description =
    "SuperMemo 2 经典算法。根据主动回忆的质量调整难度系数(ease)与复习间隔：回忆越轻松，间隔增长越快；遗忘则缩短并加重排。";

  initialState(): SrsState {
    return {
      algorithm: this.id,
      ease: 2.5,
      intervalDays: 0,
      dueDate: todayStr(0),
      reps: 0,
      lapses: 0,
      status: "new",
    };
  }

  review(state: SrsState, grade: Grade): SrsResult {
    const quality = qualityOf(grade);
    const correct = quality >= 3;
    let { ease, intervalDays, reps, lapses, status } = state;
    let requeueToday = false;
    let dueDate: string;
    let nextIntervalLabel: string;

    if (status === "new" || status === "learning") {
      if (!correct) {
        // 学习阶段遗忘：回到第一步，当天重排
        reps = 0;
        intervalDays = 0;
        dueDate = todayStr(0);
        requeueToday = true;
        lapses += 1;
        status = "learning";
        nextIntervalLabel = "马上重来";
      } else if (grade === 3) {
        // 秒懂：跳过剩余学习步，直接进复习期（首次 6 天）
        status = "review";
        reps = 1;
        intervalDays = 6;
        dueDate = todayStr(6);
        nextIntervalLabel = "6天后";
      } else {
        const stepIdx = Math.min(reps, LEARNING_STEPS_DAYS.length - 1);
        const nextStep = LEARNING_STEPS_DAYS[Math.min(stepIdx + 1, LEARNING_STEPS_DAYS.length - 1)];
        intervalDays = nextStep;
        dueDate = todayStr(nextStep);
        reps += 1;
        if (reps >= LEARNING_STEPS_DAYS.length) {
          // 走完学习阶梯 → 进入复习期
          status = "review";
          reps = 1;
          intervalDays = 6;
          dueDate = todayStr(6);
          nextIntervalLabel = "6天后";
        } else {
          status = "learning";
          nextIntervalLabel = nextStep === 0 ? "今天" : `${nextStep}天后`;
        }
      }
    } else {
      // review / mastered
      if (!correct) {
        ease = Math.max(MIN_EASE, ease - 0.2);
        lapses += 1;
        reps = 0;
        intervalDays = 0;
        dueDate = todayStr(0);
        status = "learning";
        requeueToday = true;
        nextIntervalLabel = "重新学习";
      } else {
        ease = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
        ease = Math.max(MIN_EASE, ease);
        if (reps <= 1) {
          intervalDays = reps === 0 ? 1 : 6;
        } else {
          intervalDays = Math.round(intervalDays * ease);
        }
        // 最低复习间隔标准线：任何一次成功复习的间隔不低于用户定义的节奏表
        intervalDays = Math.max(intervalDays, floorInterval(reps));
        reps += 1;
        dueDate = todayStr(intervalDays);
        status = intervalDays >= MASTERED_INTERVAL ? "mastered" : "review";
        nextIntervalLabel = `${intervalDays}天后`;
      }
    }

    return {
      state: { ...state, ease, intervalDays, reps, lapses, status, dueDate },
      correct,
      requeueToday,
      nextIntervalLabel,
    };
  }

  previewIntervals(state: SrsState): IntervalPreview[] {
    return GRADES.map((g) => {
      const r = this.review({ ...state, extra: { ...state.extra } }, g.value);
      return { grade: g.value, label: r.nextIntervalLabel };
    });
  }
}
