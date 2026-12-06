import { del, getAll, get, put } from "./db";
import type { StudyPlan } from "@/modules/scheduler/planner";

/** 取某本词库的日程表 */
export async function getPlan(wordbookId: string): Promise<StudyPlan | undefined> {
  return get<StudyPlan>("plans", wordbookId);
}

export async function listPlans(): Promise<StudyPlan[]> {
  return getAll<StudyPlan>("plans");
}

export async function savePlan(plan: StudyPlan): Promise<void> {
  await put("plans", plan);
}

export async function removePlan(wordbookId: string): Promise<void> {
  await del("plans", wordbookId);
}