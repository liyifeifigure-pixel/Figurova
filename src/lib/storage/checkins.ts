import { getAll, get, put } from "./db";
import type { Checkin } from "@/lib/types";

export async function getCheckin(date: string): Promise<Checkin | undefined> {
  return get<Checkin>("checkins", date);
}

export async function listCheckins(): Promise<Checkin[]> {
  return getAll<Checkin>("checkins");
}

export async function saveCheckin(c: Checkin): Promise<void> {
  await put("checkins", c);
}

export function emptyCheckin(date: string): Checkin {
  return {
    date,
    newDone: 0,
    reviewDone: 0,
    correctCount: 0,
    totalDone: 0,
    plannedNewIds: [],
    plannedReviewIds: [],
    completedNewIds: [],
    completedReviewIds: [],
  };
}