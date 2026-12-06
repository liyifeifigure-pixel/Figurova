import { del, get, put } from "./db";
import type { ChallengeGroup, ChallengeGroups } from "@/lib/types";

/**
 * 老记录里 groups 是 string[][]（那时没有完成态）。读出来统一补成
 * { keys, done: false }，否则形状一变，之前分好的组会直接读崩。
 */
function normalize(record: ChallengeGroups): ChallengeGroups {
  const groups = (record.groups as (ChallengeGroup | string[])[]).map((g) =>
    Array.isArray(g) ? { keys: g, done: false } : g,
  );
  return { ...record, groups };
}

export async function getChallengeGroups(
  wordbookId: string,
): Promise<ChallengeGroups | undefined> {
  const rec = await get<ChallengeGroups>("challengeGroups", wordbookId);
  return rec ? normalize(rec) : undefined;
}

export async function saveChallengeGroups(record: ChallengeGroups): Promise<void> {
  await put("challengeGroups", record);
}

/** 标记某一组已完成。已经标过就直接返回，不重复写库 */
export async function markChallengeGroupDone(
  wordbookId: string,
  groupIndex: number,
): Promise<void> {
  const rec = await getChallengeGroups(wordbookId);
  const target = rec?.groups[groupIndex];
  if (!rec || !target || target.done) return;

  const groups = rec.groups.map((g, i) => (i === groupIndex ? { ...g, done: true } : g));
  await saveChallengeGroups({ ...rec, groups });
}

export async function removeChallengeGroups(wordbookId: string): Promise<void> {
  await del("challengeGroups", wordbookId);
}
