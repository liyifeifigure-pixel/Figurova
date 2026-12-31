import type { Checkin, Settings, WordEntry, Wordbook } from "@/lib/types";
import { indexOfBook } from "@/lib/wordbook/entryIndex";
import { progressMap, progressForKeys } from "@/lib/storage/progress";
import { readBooks } from "@/lib/storage/wordbooks";
import { queueScope } from "@/lib/storage/session";
import { buildTodayQueue, createWordState, type SchedulerConfig, type WordState } from "@/modules/scheduler/scheduler";

export interface QueueItem {
  /** 归一化词形 */
  key: string;
  kind: "new" | "review";
  entry: WordEntry;
  /** 释义来源词库 */
  wordbookId: string;
  wordbookName: string;
  /** 判定前的状态（本地副本，落库在 grade 里做） */
  state: WordState;
}

function remaining(planned: string[] = [], completed: string[] = []) {
  const done = new Set(completed);
  return planned.filter(key => !done.has(key));
}

export async function loadTodayQueue(
  wordbooks: Wordbook[], settings: Settings, checkin: Checkin, cfg: SchedulerConfig,
): Promise<{ items: QueueItem[]; updatedPlan?: Checkin }> {
  const { date } = checkin;
  const ids = new Set(settings.enabledWordbookIds);
  const enabled = wordbooks.filter(book => ids.has(book.id));
  if (!enabled.length) return { items: [] };
  const focus = enabled.find(book => book.id === settings.currentWordbookId) ?? enabled[0];
  const ordered = [focus, ...enabled.filter(book => book !== focus)];
  const byId = new Map(wordbooks.map(book => [book.id, book]));
  const scope = queueScope(date, settings);
  const reuse = checkin.planScope === scope &&
    Boolean(checkin.plannedNewIds?.length || checkin.plannedReviewIds?.length);
  const newIds = reuse ? remaining(checkin.plannedNewIds, checkin.completedNewIds) : [];
  const reviewIds = reuse ? remaining(checkin.plannedReviewIds, checkin.completedReviewIds) : [];
  if (reuse && !newIds.length && !reviewIds.length) return { items: [] };

  const progress = reuse ? await progressForKeys([...newIds, ...reviewIds]) : await progressMap();
  const stateOf = (id: string) => ({ ...(progress.get(id)?.state ?? createWordState(id)), id });
  const items: QueueItem[] = [];

  function append(state: WordState, kind: QueueItem["kind"]) {
    const key = state.id;
    // 复习优先使用首次学习时的释义，原词库已删除时回退到启用词库。
    const source = kind === "review" ? progress.get(key)?.sourceWordbookId : undefined;
    const original = source ? byId.get(source) : undefined;
    const book = original && indexOfBook(original).has(key)
      ? original : ordered.find(b => indexOfBook(b).has(key));
    if (!book) return;
    items.push({ key, kind, state, entry: indexOfBook(book).get(key)!,
      wordbookId: book.id, wordbookName: book.name });
  }

  // 只补读本轮复习确实用到的、当前未启用的来源词库。
  async function loadSources(keys: string[]) {
    const missing = new Set<string>();
    for (const key of keys) {
      const id = progress.get(key)?.sourceWordbookId;
      if (id && !byId.has(id)) missing.add(id);
    }
    if (missing.size) for (const book of await readBooks(missing)) byId.set(book.id, book);
  }

  if (reuse) {
    await loadSources(reviewIds);
    newIds.forEach(id => append(stateOf(id), "new"));
    reviewIds.forEach(id => append(stateOf(id), "review"));
    return { items };
  }

  const states = Array.from(indexOfBook(focus).keys(), stateOf);
  const quota = Math.max(0, settings.newPerDay - checkin.newDone);
  const queue = buildTodayQueue(states, date, cfg, quota);
  await loadSources(queue.reviewWords.map(w => w.id));
  queue.newWords.forEach(state => append(state, "new"));
  queue.reviewWords.forEach(state => append(state, "review"));
  return {
    items,
    updatedPlan: {
      ...checkin,
      planScope: scope,
      plannedNewIds: queue.newWords.map(w => w.id),
      plannedReviewIds: queue.reviewWords.map(w => w.id),
      completedNewIds: checkin.completedNewIds ?? [],
      completedReviewIds: checkin.completedReviewIds ?? [],
    },
  };
}
