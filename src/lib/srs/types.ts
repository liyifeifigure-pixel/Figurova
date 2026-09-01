export type Grade = 0 | 1 | 2 | 3;

export interface GradeMeta {
  value: Grade;
  label: string;
  color: string;
  quality: number;
}

export const GRADES: GradeMeta[] = [
  { value: 0, label: "忘记", color: "#e34d59", quality: 0 },
  { value: 1, label: "模糊", color: "#ed7b2f", quality: 3 },
  { value: 2, label: "认识", color: "#0052d9", quality: 4 },
  { value: 3, label: "秒懂", color: "#00a870", quality: 5 },
];

export type WordStatus = "new" | "learning" | "review" | "mastered";

export interface SrsState {
  algorithm: string;
  ease: number;
  intervalDays: number;
  dueDate: string;
  reps: number;
  lapses: number;
  status: WordStatus;
  extra?: Record<string, unknown>;
}

export interface SrsResult {
  state: SrsState;
  correct: boolean;
  requeueToday: boolean;
  nextIntervalLabel: string;
}

export interface IntervalPreview {
  grade: Grade;
  label: string;
}

export interface SrsAlgorithm {
  id: string;
  name: string;
  description: string;
  initialState(): SrsState;
  review(state: SrsState, grade: Grade): SrsResult;
  previewIntervals(state: SrsState): IntervalPreview[];
}
