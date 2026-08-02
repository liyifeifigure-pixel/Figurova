import type { Checkin } from "../types";
import { getAll, put, clearStore } from "./db";

export async function loadCheckins(): Promise<Checkin[]> {
  return getAll<Checkin>("checkins");
}

export async function saveCheckin(c: Checkin): Promise<void> {
  await put("checkins", c);
}

export async function clearCheckins(): Promise<void> {
  await clearStore("checkins");
}
