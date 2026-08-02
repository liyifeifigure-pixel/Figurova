# Fiwords 记忆算法与排期规范（Fiwords SRS & Scheduler Spec）

> 版本：draft（2026-08-02）
> 适用范围：`src/lib/srs/*` 全部实现，以及任何希望接入的第三方记忆算法 / 排期器。
> 本规范与 `src/lib/srs/types.ts` 等源文件冲突时，以源文件为准；请保持同步。

---

## 0. 设计原则

- **本地优先、离线可用**：全部逻辑为零依赖的纯函数（TypeScript），不读写网络、不依赖存储。
- **记忆模式可插拔**：通过 `SrsAlgorithm` 接口解耦具体算法；SM-2 只是默认实现之一，可随意扩展。
- **排期与算法分离**：`planner.ts` 只依赖"间隔模型"推演复习日，不绑定具体算法实现。
- **对开发者友好**：状态对象（`SrsState`）字段语义明确、可扩展；新增算法只需实现接口并注册。

---

## 1. 核心概念

### 1.1 评分档位 Grade（四档）

用户每次复习给出一档评分，表示"从大脑提取该词的费力程度"。`quality` 是算法内部使用的 0–5 质量分，由 `GRADES` 常量固定映射：

| Grade | Label | 含义 | quality | 是否算正确回忆 (`correct`) |
|------:|-------|------|--------:|--------------------------:|
| 0 | 忘记 | 完全提取失败 | 0 | 否 |
| 1 | 模糊 | 勉强 / 临界提取 | 3 | 是（临界成功，quality = 3 刚好过线） |
| 2 | 认识 | 顺利提取 | 4 | 是 |
| 3 | 秒懂 | 毫不费力 | 5 | 是 |

**约定：`correct = quality >= 3`。** 任何算法都应沿用此映射，以保持 UI 与跨算法一致。

### 1.2 复习状态 WordStatus

| 状态 | 含义 |
|------|------|
| `new` | 从未学过 |
| `learning` | 学习阶段（短间隔阶梯） |
| `review` | 复习阶段（长间隔） |
| `mastered` | 已掌握（间隔达到算法阈值） |

### 1.3 状态对象 SrsState

```ts
interface SrsState {
  algorithm: string;                 // 来源算法 id
  ease: number;                      // 难度系数（SM-2 用；其他算法可忽略/复用）
  intervalDays: number;              // 当前间隔（天）
  dueDate: string;                   // 下次到期，YYYY-MM-DD（见 §5 时区约定）
  reps: number;                      // 连续正确回忆次数
  lapses: number;                    // 遗忘（评分 < 3）累计次数
  status: WordStatus;
  extra?: Record<string, unknown>;   // 算法私有数据（如 FSRS 权重向量）
}
```

- `extra` 用于存放算法专属状态，框架不解释；**持久化时必须整体保存**，否则算法状态会丢失。

### 1.4 复习结果 SrsResult

```ts
interface SrsResult {
  state: SrsState;            // 新状态（不可修改入参）
  correct: boolean;           // 本次是否成功回忆
  requeueToday: boolean;      // 是否需在当天重新排队（学习阶段遗忘/未达标）
  nextIntervalLabel: string;  // UI 用的"下次间隔"提示，如 "6天后" / "今天" / "马上重来"
}
```

---

## 2. 记忆模式接口 `SrsAlgorithm`（规范）

```ts
export interface SrsAlgorithm {
  id: string;
  name: string;
  description: string;
  initialState(): SrsState;
  review(state: SrsState, grade: Grade): SrsResult;
  previewIntervals(state: SrsState): IntervalPreview[];
}
```

逐方法契约：

| 成员 | 语义与约束 |
|------|-----------|
| `id` | 唯一、kebab-case（如 `"sm2"`、`"leitner"`、`"fsrs"`）。框架据此路由与持久化。 |
| `name` | 展示名。 |
| `description` | 说明，**会进 API 文档 / UI**。`description` 应说明算法依据与适用场景（开源友好）。 |
| `initialState()` | 返回新词初始状态；必须为 `new`，`dueDate` 设为当天，`ease` 取算法默认，`reps=0`、`lapses=0`、`intervalDays=0`。**无副作用**。 |
| `review(state, grade)` | **纯函数**：不得修改入参 `state`，返回全新的 `SrsState`。必须设置 `correct` / `requeueToday` / `nextIntervalLabel`。`requeueToday=true` 仅用于"当天需重练"的场景（如学习阶段遗忘）；正常进入未来日期应为 `false`。`nextIntervalLabel` 必须人类可读（中文建议："今天" / "N天后" / "马上重来" / "重新学习"）。 |
| `previewIntervals(state)` | 对四档 Grade 各调用 `review` 取 `nextIntervalLabel`，**仅预览、不得修改传入 state**（内部用副本）。 |

---

## 2.1 最低复习间隔标准线（Fiwords 默认约束）

为统一体验，Fiwords 对复习间隔施加"最低间隔封底"：任何一次**成功回忆**算出的 `intervalDays` 不得低于节奏表 `FLOOR_TABLE = [1, 2, 4, 7, 15, 30]`（按"第 N 次成功复习"索引，超出表长取末档 30 天）。

- **目的**：保证复习节奏不低于成熟 App 的通用间隔（用户自定义的基线），同时保留 SM-2 的自适应上限。
- **实现**：在 `review` 阶段 `correct` 分支、算出 `intervalDays` 后 `intervalDays = Math.max(intervalDays, floorInterval(reps))`（`reps` 为处理前的"本次是第几次成功复习"）。
- **学习阶段不套用**：学习阶梯 0/1/3 天是"学习步"而非复习间隔，封底只在 `review` / `mastered` 阶段生效。
- **自定义**：修改 `sm2.ts` 的 `FLOOR_TABLE` 即可调整基线；若要完全放开，置为 `[0]` 或空。
- **排期器一致性**：`planner.ts` 的 `stepSim` 复用同一 `FLOOR_TABLE`，保证排期推演的旧词间隔与算法实际一致。
- **实测注意**：SM-2 默认首间隔 6 天、ease≈2.5，实际间隔（6/15/38/95…）远大于此表，因此封底在默认参数下**不会触发**——它只是保险下限。若希望默认节奏"至少和该表一样密"（间隔不长于表），需把 SM-2 首间隔调小，或改用固定阶梯算法（见 §3 的 Leitner 思路，把 `BOX_INTERVALS` 设为 `[1,2,4,7,15,30]` 即贴合）。

---

## 3. 实现并注册一个新算法（示例）

以 **Leitner 五箱系统** 为例（间隔 1/2/4/8/16 天，答对升级、答错回箱 1）：

```ts
import { SrsAlgorithm, SrsState, SrsResult, IntervalPreview, Grade, GRADES } from "./types";

const BOX_INTERVALS = [1, 2, 4, 8, 16];
const MASTERED_BOX = 4; // 第 5 箱（索引 4）视为掌握

export class LeitnerAlgorithm implements SrsAlgorithm {
  id = "leitner";
  name = "Leitner 箱系统";
  description = "经典五箱间隔重复：答对升级、答错回箱1；间隔固定为 1/2/4/8/16 天。简单可预测。";

  initialState(): SrsState {
    return {
      algorithm: this.id,
      ease: 1,
      intervalDays: BOX_INTERVALS[0],
      dueDate: todayStr(0),
      reps: 0,
      lapses: 0,
      status: "learning",
      extra: { box: 0 }, // 私有状态放 extra
    };
  }

  review(state: SrsState, grade: Grade): SrsResult {
    const correct = GRADES.find((g) => g.value === grade)!.quality >= 3;
    let box = (state.extra?.box as number) ?? 0;
    let requeueToday = false;
    if (correct) box = Math.min(BOX_INTERVALS.length - 1, box + 1);
    else { box = 0; requeueToday = true; }

    const intervalDays = BOX_INTERVALS[box];
    const status = box >= MASTERED_BOX ? "mastered" : "learning";
    const dueDate = todayStr(box === 0 ? 0 : intervalDays);

    return {
      state: {
        ...state,
        intervalDays,
        status,
        dueDate,
        reps: correct ? state.reps + 1 : 0,
        lapses: correct ? state.lapses : state.lapses + 1,
        extra: { box },
      },
      correct,
      requeueToday,
      nextIntervalLabel: box === 0 ? "今天" : `${intervalDays}天后`,
    };
  }

  previewIntervals(state: SrsState): IntervalPreview[] {
    return GRADES.map((g) => ({
      grade: g.value,
      label: this.review({ ...state, extra: { ...state.extra } }, g.value).nextIntervalLabel,
    }));
  }
}
```

注册（在 `index.ts` 的 `algorithms` 增加）：

```ts
import { LeitnerAlgorithm } from "./leitner";
export const algorithms = {
  sm2: new Sm2Algorithm(),
  leitner: new LeitnerAlgorithm(), // 新增一行即可
};
```

框架的 `getAlgorithm(id)` / `listAlgorithms()` 自动识别，UI 与排期器无需改动。

---

## 4. 排期器 Scheduler 规范（`planner.ts`）

独立生成"每天新词 + 旧词"日程，依据：词库总词数、每日新词量、复习容量、遗忘规律。

### 4.1 输入 `PlanInput`

| 字段 | 类型 | 默认 | 说明 |
|------|------|------|------|
| `totalWords` | number | 必填 | 词库总词数 |
| `newPerDay` | number | 必填 | 每日新词目标（≥1） |
| `reviewCapPerDay` | number? | 无 | 每日复习上限（仅旧词） |
| `dailyCap` | number? | `newPerDay + reviewCap` | 每日总上限（新+旧） |
| `startDate` | string? | 今天 | 起始 YYYY-MM-DD |
| `assumeGrade` | Grade? | 2 | 模拟时假设每次评分 |
| `horizonDays` | number? | 180 | 单条词模拟复习的视野天数 |
| `maxDays` | number? | 365 | 排期最大天数 |
| `graceDays` | number? | 3 | 复习顺延容忍窗口（天） |

### 4.2 输出 `StudyPlan` / `DayPlan`

```ts
interface DayPlan {
  date: string;          // YYYY-MM-DD
  dayIndex: number;       // 距起点的天数偏移（0 起）
  newWords: number[];     // 当日新词序号（词库内 0-based）
  reviewWords: number[];  // 当日旧词序号
  newCount: number;
  reviewCount: number;
  total: number;          // newCount + reviewCount
  overCapacity: boolean;  // 是否超容量
}

interface StudyPlan {
  startDate: string;
  days: DayPlan[];
  totalWords: number;
  newPerDay: number;
  reviewCapPerDay?: number;
  dailyCap: number;
  daysToCoverAll: number; // 学完所有新词需要的天数
  lastDayIndex: number;
  warnings: string[];
}
```

- 词的标识用**词库内序号**（0-based）；`newWords` / `reviewWords` 存这些序号。
- `overCapacity`：当日总量超 `dailyCap`，或旧词超 `reviewCap`（若设置）。

### 4.3 `buildPlan` 算法语义

1. **新词摊日**：第 `d` 天新词 = 序号区间 `[d*newPerDay, (d+1)*newPerDay)`。
2. **旧词推演**：每条词从学习日起，按 SM-2 间隔模型 `stepSim`（学习阶梯 0/1/3 天 → 6 → 6×ease → … → 间隔 ≥60 天判掌握）推演未来所有复习日，归桶到绝对天。
3. **容量约束**：每日 `新+旧 ≤ dailyCap`，旧词 ≤ `reviewCap`。超额旧词顺延到 `graceDays` 内最早空位；塞不下则留原日并写入 `warnings`。

### 4.4 约定

- 排期是**静态预测**（假设每次都按 `assumeGrade` 作答）。真实学习时以 `SrsAlgorithm.review` 的实际产出为准；排期表用于"大致规划 / 容量提醒"，**不替代逐次复习**。
- 排期器当前内嵌 SM-2 间隔模型（见 §6 扩展点：支持多算法排期）。

---

## 5. 全局兼容约定（必读，避免时区坑）

- **日期格式**：一律 `YYYY-MM-DD` 字符串。
- **时区**：按**本地时区**处理。**严禁**用 `new Date().toISOString().slice(0, 10)` 做日期切片——它返回 UTC，东八区在本地晚 23:00 后会退回前一天。推荐实现：

```ts
function todayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(base: string, offset: number): string {
  const [y, m, d] = base.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offset);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}
```

- **纯函数**：所有实现不得有 I/O、不得读写存储、不得修改入参；便于单测与确定性排期。
- **无副作用**：`review` / `initialState` 不依赖全局可变状态。

---

## 6. 扩展点清单

1. **新增记忆算法**：实现 `SrsAlgorithm` + 在 `index.ts` 注册（见 §3）。
2. **新增评分档位**：当前固定四档；若要改，需同步 `GRADES` 与 UI（属破坏性变更，需另立版本号）。
3. **多算法排期**：把 `planner.ts` 的 `stepSim` 抽象为"可注入间隔函数"，由算法提供（目前内嵌 SM-2）。
4. **排期参数扩展**：新增字段直接加 `PlanInput`，保持向后兼容（带默认值）。

---

## 7. 自检与测试

- `src/lib/srs/verify.ts`：SM-2 数值断言（新词秒懂→review、连续正确→mastered、遗忘→重排）。
- `src/lib/srs/planner.verify.ts`：排期断言（总词数 = 新词总数、`daysToCoverAll` 正确、存在复习排程、超容量被标记）。

运行（依赖安装完成后）：

```bash
node_modules/.bin/tsx src/lib/srs/verify.ts
node_modules/.bin/tsx src/lib/srs/planner.verify.ts
```

---

## 8. 目录结构

```
src/lib/srs/
  types.ts          # 接口与类型（本规范的权威来源）
  sm2.ts            # SM-2 默认实现
  index.ts          # 算法注册表 getAlgorithm / listAlgorithms
  planner.ts        # 排期器
  verify.ts         # SM-2 自检
  planner.verify.ts # 排期自检
```
