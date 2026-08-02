// 记忆模式（SRS）核心类型定义
// 设计目标：记忆算法可插拔（SM-2 / Leitner / FSRS ...），本文件不绑定任何具体算法。

/** 用户侧评分档位：对应"从大脑提取信息的难度" */
export type Grade = 0 | 1 | 2 | 3; // 忘记 / 模糊 / 认识 / 秒懂

/** 单个评分档位的元信息 */
export interface GradeMeta {
  value: Grade;
  label: string;
  color: string;
  /** 映射到算法内部的 quality（0-5，SM-2 用；<3 视为回忆失败） */
  quality: number;
}

/**
 * 四档评分 → 提取质量映射。
 * 依据：主动回忆的"费力程度"决定记忆巩固强度。
 * 忘记=完全提取失败(0)；模糊=勉强提取(3，临界)；认识=顺利(4)；秒懂=毫不费力(5)。
 */
export const GRADES: GradeMeta[] = [
  { value: 0, label: "忘记", color: "#e34d59", quality: 0 },
  { value: 1, label: "模糊", color: "#ed7b2f", quality: 3 },
  { value: 2, label: "认识", color: "#0052d9", quality: 4 },
  { value: 3, label: "秒懂", color: "#00a870", quality: 5 },
];

/** 单词的复习状态分类 */
export type WordStatus = "new" | "learning" | "review" | "mastered";

/**
 * 一个单词的 SRS 状态。
 * 字段对算法中立：具体算法自行解释 ease / intervalDays / extra。
 */
export interface SrsState {
  /** 使用的算法 id（决定如何解读下方字段） */
  algorithm: string;
  /** 难度系数（SM-2 用，其余算法可忽略或复用） */
  ease: number;
  /** 当前间隔天数 */
  intervalDays: number;
  /** 下次到期日期（YYYY-MM-DD） */
  dueDate: string;
  /** 连续成功回忆次数 */
  reps: number;
  /** 遗忘（评分<3）累计次数 */
  lapses: number;
  status: WordStatus;
  /** 算法私有数据（如 FSRS 的权重向量），保证可扩展 */
  extra?: Record<string, unknown>;
}

/** 一次复习的产出 */
export interface SrsResult {
  state: SrsState;
  /** 本次是否正确回忆（quality >= 3） */
  correct: boolean;
  /** 是否需要在当天重新排队（学习阶段遗忘/未达标） */
  requeueToday: boolean;
  /** 人类可读的"下次间隔"提示，用于 UI 按钮 */
  nextIntervalLabel: string;
}

/** 评分预览项 */
export interface IntervalPreview {
  grade: Grade;
  label: string;
}

/**
 * 记忆模式接口 —— 可插拔的核心。
 * 开发者实现本接口并注册到 algorithms，即可新增一种记忆/排期策略。
 */
export interface SrsAlgorithm {
  /** 算法唯一 id */
  id: string;
  /** 展示名 */
  name: string;
  /** 说明（会进 API 文档，便于开源用户理解） */
  description: string;
  /** 新词的初始状态 */
  initialState(): SrsState;
  /** 根据一次评分更新状态 */
  review(state: SrsState, grade: Grade): SrsResult;
  /** 预览四档评分各自的下次间隔（仅用于 UI 提示，不改状态） */
  previewIntervals(state: SrsState): IntervalPreview[];
}
