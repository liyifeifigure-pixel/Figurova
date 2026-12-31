import { useCallback, useEffect, useMemo, useReducer } from "react";
import { useStudy, type QueueItem } from "@/stores/study";
import { useWordbooks } from "@/stores/wordbooks";
import { clearSession, loadSession, saveSession, queueScope } from "@/lib/storage/session";
import { restoreFlow, transition } from "./flow";

export function useStudyFlow() {
  const items = useStudy(s => s.items);
  const grade = useStudy(s => s.grade);
  const completeNew = useStudy(s => s.completeNew);
  const newItems = useMemo(() => items.filter((i) => i.kind === "new"), [items]);
  const reviewItems = useMemo(() => items.filter((i) => i.kind === "review"), [items]);

  const [flow, dispatch] = useReducer(transition, null, () => {
    const { date, checkin } = useStudy.getState();
    const scope = queueScope(date, useWordbooks.getState().settings);
    return restoreFlow(date, scope, newItems.map(i => i.key), reviewItems.map(i => i.key),
      checkin.totalDone, loadSession(date));
  });
  useEffect(() => {
    if (flow.phase === "done") clearSession();
    else {
      const { passedKeys: _passed, ...snapshot } = flow;
      saveSession(snapshot);
    }
  }, [flow]);

  const { phase: stage, batchKeys, retryKey, typeKey, spellKey, reviewKey,
    pickQueue, pickRound, passedKeys, typedKeys, doneCount, totalToday } = flow;
  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items]);
  const batch = useMemo(
    () => batchKeys.map((k) => byKey.get(k)).filter((x): x is QueueItem => Boolean(x)),
    [batchKeys, byKey],
  );
  /** 回退重练时打字页只放这一个词 */
  const retryItems = useMemo(() => {
    const one = retryKey ? byKey.get(retryKey) : undefined;
    return one ? [one] : [];
  }, [retryKey, byKey]);

  const typeIndex = typeKey ? Math.max(0, batchKeys.indexOf(typeKey)) : 0;
  const spellIndex = spellKey ? Math.max(0, batchKeys.indexOf(spellKey)) : 0;

  /**
   * 进度条：复习词一评就是一整词；新词按「选释义 1/3、打字 1/3、拼写 1/3」累计，
   * 拼对的那 1/3 记进 doneCount。这样选释义和打字阶段条也会走，不再等到拼写才动。
   */
  const total = totalToday || items.length;
  const pickPending = new Set(pickQueue);
  const passedSet = new Set(passedKeys);
  const typedSet = new Set(typedKeys);
  let units = doneCount;
  for (const i of newItems) {
    if (passedSet.has(i.key)) continue;
    if (stage === "pick") units += pickPending.has(i.key) ? 0 : 1 / 3;
    else if (stage === "type" || stage === "spell")
      units += typedSet.has(i.key) ? 2 / 3 : 1 / 3;
    else units += 2 / 3; // review：新词都已拼对，只差复习词
  }
  const percent = total ? Math.min(100, Math.round((units / total) * 100)) : 0;

  const reviewIndex = reviewKey
    ? Math.max(0, reviewItems.findIndex((i) => i.key === reviewKey))
    : 0;

  const onPickCursor = useCallback((queue: string[], round: number) =>
    dispatch({ type: "picking", queue, round }), []);
  const onTypeCursor = useCallback((key: string) => dispatch({ type: "typing", key }), []);
  const onSpellCursor = useCallback((key: string) => dispatch({ type: "spelling", key }), []);
  const onReviewCursor = useCallback((key: string) => dispatch({ type: "reviewing", key }), []);
  const finishPick = useCallback(() =>
    dispatch({ type: "picked", keys: newItems.map(i => i.key) }), [newItems]);
  const finishType = useCallback(() => dispatch({ type: "typed" }), []);
  const finishSpell = useCallback(() =>
    dispatch({ type: "spelled", hasReviews: reviewItems.length > 0 }), [reviewItems]);
  const finishReview = useCallback(() => dispatch({ type: "finished" }), []);
  const onPass = useCallback((item: QueueItem) => {
    void completeNew(item);
    dispatch({ type: "passed", key: item.key });
  }, [completeNew]);
  const onFail = useCallback((item: QueueItem) => dispatch({ type: "failed", key: item.key }), []);
  const onResult = useCallback((item: QueueItem, passed: boolean) => {
    void grade(item, passed ? 2 : 0);
    dispatch({ type: "reviewed" });
  }, [grade]);

  return {
    stage, newItems, reviewItems, percent, pickQueue, pickRound, batchKeys, batch,
    retryKey, retryItems, typeIndex, spellIndex, reviewIndex,
    onPickCursor, onTypeCursor, onSpellCursor, onReviewCursor,
    finishPick, finishType, finishSpell, finishReview, onPass, onFail, onResult,
  };
}
