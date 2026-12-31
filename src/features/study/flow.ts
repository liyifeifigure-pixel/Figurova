import type { StudySession } from "@/lib/storage/session";

export type Flow = StudySession & { passedKeys: string[]; typedKeys: string[]; retryKey: string };

export function restoreFlow(
  date: string, scope: string, keys: string[], reviews: string[], done: number,
  saved: StudySession | null,
): Flow {
  const current = saved?.date === date && saved.scope === scope ? saved : null;
  const live = new Set(keys);
  const keep = (list?: string[]) => (list ?? []).filter(k => live.has(k));
  const fallback = reviews.length ? "review" : "done";
  const state: Flow = {
    date, scope, phase: keys.length ? "pick" : fallback,
    totalToday: done + keys.length + reviews.length, doneCount: done,
    reviewKey: "", batchKeys: [], reflowKeys: [], pickQueue: keys,
    pickRound: 0, typeKey: "", spellKey: "", retryKey: "", passedKeys: [], typedKeys: [],
  };
  if (!current) return state;
  if (reviews.includes(current.reviewKey)) state.reviewKey = current.reviewKey;
  if (!keys.length) return state;

  if (current.phase === "pick") {
    const pending = keep(current.pickQueue);
    if (pending.length) {
      state.pickQueue = pending;
      state.pickRound = current.pickRound;
    }
    return state;
  }
  // 已提交的词以数据库为准。快照超前时，从仍未完成的词重新开始。
  if (current.phase !== "type" && current.phase !== "spell") return state;
  const batch = keep(current.batchKeys);
  const reflow = keep(current.reflowKeys);
  if (!batch.length && !reflow.length) return state;
  state.phase = batch.length ? current.phase : "type";
  state.batchKeys = batch.length ? batch : reflow;
  state.reflowKeys = batch.length ? reflow : [];
  state.pickQueue = [];
  state.typedKeys = keep(current.typedKeys);
  if (batch.includes(current.typeKey)) state.typeKey = current.typeKey;
  if (batch.includes(current.spellKey)) state.spellKey = current.spellKey;
  if (state.phase === "type" && current.retryKey && batch.includes(current.retryKey)) {
    state.retryKey = state.spellKey = current.retryKey;
  }
  return state;
}

type Action =
  | { type: "picking"; queue: string[]; round: number }
  | { type: "picked"; keys: string[] }
  | { type: "typing" | "spelling" | "reviewing" | "failed" | "passed"; key: string }
  | { type: "typed" | "reviewed" | "finished" }
  | { type: "spelled"; hasReviews: boolean };

export function transition(s: Flow, a: Action): Flow {
  switch (a.type) {
    case "picking":
      if (s.phase !== "pick" || (s.pickQueue === a.queue && s.pickRound === a.round)) return s;
      return { ...s, pickQueue: a.queue, pickRound: a.round };
    case "picked":
      return s.phase !== "pick" ? s : { ...s, phase: "type", batchKeys: a.keys, pickQueue: [] };
    case "typing": {
      if (s.phase !== "type" || s.typeKey === a.key || s.retryKey) return s;
      const i = s.batchKeys.indexOf(a.key);
      const typedKeys = i > 0 ? [...new Set([...s.typedKeys, ...s.batchKeys.slice(0, i)])] : s.typedKeys;
      return { ...s, typeKey: a.key, typedKeys };
    }
    case "typed":
      if (s.phase !== "type") return s;
      if (s.retryKey) return { ...s, phase: "spell", spellKey: s.retryKey, retryKey: "" };
      return { ...s, phase: "spell", spellKey: "", reflowKeys: [],
        typedKeys: [...new Set([...s.typedKeys, ...s.batchKeys])] };
    case "spelling":
      return s.phase !== "spell" || s.spellKey === a.key ? s : { ...s, spellKey: a.key };
    case "failed":
      return s.phase !== "spell" ? s : { ...s, phase: "type", retryKey: a.key, spellKey: a.key };
    case "passed":
      if (s.phase !== "spell" || s.passedKeys.includes(a.key)) return s;
      return { ...s, doneCount: s.doneCount + 1, passedKeys: [...s.passedKeys, a.key],
        reflowKeys: s.reflowKeys.filter(k => k !== a.key) };
    case "spelled":
      if (s.phase !== "spell") return s;
      if (s.reflowKeys.length) return { ...s, phase: "type", batchKeys: s.reflowKeys,
        reflowKeys: [], typeKey: "", spellKey: "" };
      return { ...s, phase: a.hasReviews ? "review" : "done" };
    case "reviewing":
      return s.phase !== "review" || s.reviewKey === a.key ? s : { ...s, reviewKey: a.key };
    case "reviewed":
      return s.phase !== "review" ? s : { ...s, doneCount: s.doneCount + 1 };
    case "finished":
      return s.phase !== "review" ? s : { ...s, phase: "done" };
  }
}
