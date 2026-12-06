import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Icon } from "@/ui/icon";
import { useStudy, type QueueItem } from "@/stores/study";
import { useWordbooks } from "@/stores/wordbooks";
import { pageGutter } from "@/app/layout";
import { clearSession, loadSession, saveSession, queueScope } from "@/lib/storage/session";
import { useFrameReveal } from "@/modules/frame-reveal";
import { cn } from "@/lib/utils";
import { PickStage } from "./study/PickStage";
import { TypeStage } from "./study/TypeStage";
import { SpellStage } from "./study/SpellStage";
import { ReviewStage } from "./study/ReviewStage";

/**
 * 打卡页的阶段机。
 *
 * 新词：选释义（整批）→ 打字循环（整批）→ 拼写测试（整批）。拼错的词回到打字循环，
 * 练完自己再点「下一个」进复测，直到全部拼对。之后才是到期复习，最后打卡完成。
 *
 * 阶段推进由页面自己管，store 只负责按词落库：新词通过拼写才算学过，
 * 复习也只考拼写（对=通过、错=忘记），不再让用户点四档自评。
 *
 * 进度按日期存一份快照（lib/storage/session），退出再进接着做；
 * 快照只存「停在哪个词」，当前题会重新出，输入框里的半截字母不保留。
 */
type Phase = "pick" | "type" | "spell" | "review" | "done";

export function TodayPage() {
  const navigate = useNavigate();

  const ready = useStudy((s) => s.ready);
  const error = useStudy((s) => s.error);
  const items = useStudy((s) => s.items);
  const checkin = useStudy((s) => s.checkin);
  const init = useStudy((s) => s.init);
  const grade = useStudy((s) => s.grade);
  const completeNew = useStudy((s) => s.completeNew);

  const booksReady = useWordbooks((s) => s.ready);
  const enabledCount = useWordbooks((s) => s.settings.enabledWordbookIds.length);

  const [phase, setPhase] = useState<Phase>("pick");
  /** 打字与拼写共用的这一批（词形，回炉时换成拼错的那几个） */
  const [batchKeys, setBatchKeys] = useState<string[]>([]);
  /** 拼写测试拼错的词，这一批测完再回到打字循环 */
  const [reflowKeys, setReflowKeys] = useState<string[]>([]);
  const [totalToday, setTotalToday] = useState(0);
  const [doneCount, setDoneCount] = useState(0);
  /** 复习停在哪一个词（存词形，已评过的词重进后不在队列里也不会跳词） */
  const [reviewKey, setReviewKey] = useState("");
  /** 选释义阶段的队列与轮次 */
  const [pickQueue, setPickQueue] = useState<string[]>([]);
  const [pickRound, setPickRound] = useState(0);
  /** 打字 / 拼写停在哪一个词（存词形，批次变短也不会跳词） */
  const [typeKey, setTypeKey] = useState("");
  const [spellKey, setSpellKey] = useState("");
  /** 测试拼错后回退重练的那个词 */
  const [retryKey, setRetryKey] = useState("");

  const restoredRef = useRef(false);
  const [restored, setRestored] = useState(false);
  /** 队列按当前词库重算完才接快照，否则会拿旧队列去配旧快照 */
  const [loaded, setLoaded] = useState(false);
  /** 首页先停在入口，不直接把用户丢进选项 */
  const [started, setStarted] = useState(false);
  /** 本会话已拼对的新词（重进后这些词已不在队列里，不用持久化） */
  const [passedKeys, setPassedKeys] = useState<string[]>([]);
  /** 至少完整过完一遍打字的新词（跨回炉轮累积），进度条的打字分按它算 */
  const [typedKeys, setTypedKeys] = useState<string[]>([]);

  // 开始按钮 → 按钮框扩大成整页的进场转场（只进不出）
  // 壳用整窗 #root：遮罩是完整旧页面（含侧栏与底色），洞外不会露出空白
  // 描边透明：保留框的几何边界，但不画那圈线
  const fr = useFrameReveal({
    shell: () => document.getElementById("root"),
    line: "transparent",
  });

  useEffect(() => {
    let alive = true;
    void init().finally(() => {
      if (alive) setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [init]);

  const newItems = useMemo(() => items.filter((i) => i.kind === "new"), [items]);
  const reviewItems = useMemo(() => items.filter((i) => i.kind === "review"), [items]);

  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items]);
  const batch = useMemo(
    () => batchKeys.map((k) => byKey.get(k)).filter((x): x is QueueItem => Boolean(x)),
    [batchKeys, byKey],
  );
  const reflow = useMemo(
    () => reflowKeys.map((k) => byKey.get(k)).filter((x): x is QueueItem => Boolean(x)),
    [reflowKeys, byKey],
  );
  /** 回退重练时打字页只放这一个词 */
  const retryItems = useMemo(() => {
    const one = retryKey ? byKey.get(retryKey) : undefined;
    return one ? [one] : [];
  }, [retryKey, byKey]);

  // 队列就绪后把快照接回来；只接一次，避免每轮渲染重放
  useEffect(() => {
    if (!ready || !loaded || restoredRef.current) return;
    restoredRef.current = true;

    const date = useStudy.getState().date;
    const scope = queueScope(date, useWordbooks.getState().settings);
    const saved = loadSession(date);
    // 换了词库 / 启用组合 / 每日上限，旧快照不属于这套队列，直接丢掉
    const session = saved && saved.scope === scope ? saved : null;
    const live = new Map(useStudy.getState().items.map((i) => [i.key, i]));
    const keep = (list: string[] | undefined) => (list ?? []).filter((k) => live.has(k));

    if (session) {
      const nextBatch = keep(session.batchKeys);
      const nextReflow = keep(session.reflowKeys);
      const nextPick = keep(session.pickQueue);
      const reviews = useStudy.getState().items.filter((i) => i.kind === "review");

      setBatchKeys(nextBatch);
      setReflowKeys(nextReflow);
      setPickQueue(nextPick);
      setPickRound(session.pickRound);
      setTypedKeys(session.typedKeys ?? []);
      setTypeKey(session.typeKey || "");
      setSpellKey(session.spellKey || "");
      setReviewKey(session.reviewKey || "");
      setDoneCount(Math.max(session.doneCount, useStudy.getState().checkin.totalDone));
      setTotalToday(session.totalToday || useStudy.getState().items.length);

      // 阶段按「还剩什么可做」校正，别恢复到一个空阶段
      let next: Phase = session.phase;
      if (next === "pick" && !nextPick.length) {
        next = nextBatch.length ? "type" : reviews.length ? "review" : "done";
      }
      if (next === "type" && !nextBatch.length) {
        if (nextReflow.length) {
          setBatchKeys(nextReflow);
          setReflowKeys([]);
          setTypeKey("");
          setSpellKey("");
        } else {
          next = reviews.length ? "review" : "done";
        }
      }
      if (next === "spell" && !nextBatch.length) {
        if (nextReflow.length) {
          setBatchKeys(nextReflow);
          setReflowKeys([]);
          setTypeKey("");
          setSpellKey("");
          next = "type";
        } else {
          next = reviews.length ? "review" : "done";
        }
      }
      if (next === "review" && !reviews.length) next = "done";
      setPhase(next);
    } else {
      // 没有快照（或换了日期）：按今天的队列从头开始，进度条基线与打卡记录对齐
      const rest = useStudy.getState().items.length;
      const done = useStudy.getState().checkin.totalDone;
      setTotalToday(rest + done);
      setDoneCount(done);
      setPickQueue(newItems.map((i) => i.key));
      setPhase("pick");
    }

    setRestored(true);
  }, [ready, loaded, newItems]);

  // 状态一变就落快照；打卡完成后清掉，明天重新开始
  useEffect(() => {
    if (!restored || !ready) return;
    if (phase === "done") {
      clearSession();
      return;
    }
    saveSession({
      date: useStudy.getState().date,
      scope: queueScope(useStudy.getState().date, useWordbooks.getState().settings),
      phase,
      totalToday,
      doneCount,
      reviewKey,
      batchKeys,
      reflowKeys,
      pickQueue,
      pickRound,
      typeKey,
      spellKey,
      typedKeys,
    });
  }, [
    restored,
    ready,
    phase,
    totalToday,
    doneCount,
    reviewKey,
    batchKeys,
    reflowKeys,
    pickQueue,
    pickRound,
    typeKey,
    spellKey,
    typedKeys,
  ]);

  const onPickCursor = useCallback((queue: string[], round: number) => {
    setPickQueue(queue);
    setPickRound(round);
  }, []);
  const onTypeCursor = useCallback(
    (key: string) => {
      setTypeKey(key);
      // 光标走过的词都算完整打过一遍（含回炉轮，去重靠 Set）
      const i = batchKeys.indexOf(key);
      if (i > 0) {
        setTypedKeys((prev) => {
          const merged = new Set(prev);
          for (const k of batchKeys.slice(0, i)) merged.add(k);
          return merged.size === prev.length ? prev : [...merged];
        });
      }
    },
    [batchKeys],
  );
  const onSpellCursor = useCallback((key: string) => setSpellKey(key), []);
  const onReviewCursor = useCallback((key: string) => setReviewKey(key), []);

  const typeIndex = typeKey ? Math.max(0, batchKeys.indexOf(typeKey)) : 0;
  const spellIndex = spellKey ? Math.max(0, batchKeys.indexOf(spellKey)) : 0;

  // 没有新词要学就跳过前三段；这条也兜住「今天什么都没有」的情况
  const stage: Phase =
    phase === "pick" && !newItems.length
      ? reviewItems.length
        ? "review"
        : "done"
      : phase;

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

  const finishPick = () => {
    setRetryKey("");
    setBatchKeys(newItems.map((i) => i.key));
    setTypeKey("");
    setSpellKey("");
    setPhase("type");
  };

  const finishType = () => {
    setReflowKeys([]);
    setRetryKey("");
    setSpellKey("");
    setTypedKeys((prev) => [...new Set([...prev, ...batchKeys])]);
    setPhase("spell");
  };

  /** 回退到打字循环练完这个词后，自己点「测试」再回去拼 */
  const retryTest = () => setPhase("spell");

  const finishSpell = () => {
    if (reflow.length) {
      setBatchKeys(reflow.map((i) => i.key));
      setReflowKeys([]);
      setTypeKey("");
      setSpellKey("");
      setPhase("type");
      return;
    }
    setPhase(reviewItems.length ? "review" : "done");
  };

  const onResult = (item: QueueItem, passed: boolean) => {
    void grade(item, passed ? 2 : 0);
    setDoneCount((c) => c + 1);
  };

  if (!booksReady || !ready || !restored) {
    return (
      <Shell>
        <Card className="items-center gap-2 py-14 text-center">
          <Icon name="rotate" size={22} className="text-muted" />
          <p className="text-caption text-muted">正在准备今日队列…</p>
        </Card>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell>
        <Card className="items-center gap-3 py-14 text-center">
          <Icon name="alert" size={24} className="text-muted" />
          <p className="text-caption text-muted">加载失败：{error}</p>
          <Button variant="outline" onClick={() => void init()}>
            重试
          </Button>
        </Card>
      </Shell>
    );
  }

  // 没选词库：提示并引导去词库
  if (enabledCount === 0) {
    return (
      <Shell>
        <Card className="items-center gap-3 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted">
            <Icon name="library" size={28} />
          </span>
          <p className="text-h4">还没有在学的词库</p>
          <p className="max-w-prose text-caption text-muted">
            先到词库页选一本「加入学习」，今天的新词和到期复习就会出现在这里。
          </p>
          <Button className="mt-1" onClick={() => navigate("/library")}>
            <Icon name="library" size={18} />
            去词库选一本
          </Button>
        </Card>
      </Shell>
    );
  }

  // 队列清空：打卡完成
  if (stage === "done") {
    const idle = checkin.totalDone === 0;
    return (
      <Shell>
        <Card className="items-center gap-3 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted">
            <Icon name={idle ? "clock" : "check"} size={28} />
          </span>
          <p className="text-h4">{idle ? "今天没有需要学的词" : "今日打卡完成"}</p>
          <p className="max-w-prose text-caption text-muted">
            {idle
              ? "已到期的复习都清完了，新词也全部学过。明天再来吧。"
              : "今天的队列已经清空，明天会有新的复习到期。"}
          </p>
          {idle ? null : (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
              <Stat label="新学" value={`${checkin.newDone}`} />
              <Stat label="复习" value={`${checkin.reviewDone}`} />
            </div>
          )}
          <Button className="mt-1" variant="outline" onClick={() => navigate("/library")}>
            去看词库
          </Button>
        </Card>
      </Shell>
    );
  }

  // 入口：默认主页先停在这里，点「开始」才进选项
  if (!started) {
    const counts = [
      newItems.length ? `新词 ${newItems.length}` : "",
      reviewItems.length ? `复习 ${reviewItems.length}` : "",
    ].filter(Boolean);

    return (
      <div className="flex h-full min-h-0 flex-col">
        <div
          className={cn(
            "mx-auto flex w-full max-w-content flex-1 flex-col items-center justify-center gap-5",
            pageGutter,
          )}
        >
          <button
            type="button"
            onClick={(e) => void fr.reveal(e.currentTarget, () => setStarted(true))}
            className="flex h-44 w-44 items-center justify-center rounded-full bg-primary text-h2 text-primary-foreground shadow-3 transition-transform duration-fast hover:scale-[1.02] active:scale-95"
          >
            开始
          </button>
          <p className="text-caption text-muted">{counts.join(" · ")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className={cn("mx-auto w-full max-w-content shrink-0", pageGutter, "pb-0")}>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-base"
            style={{ width: `${percent}%` }}
          />
        </div>
      </header>

      <div className="min-h-0 flex-1">
        {stage === "pick" && (
          <PickStage
            items={newItems}
            initialQueue={pickQueue}
            initialRound={pickRound}
            onCursor={onPickCursor}
            onDone={finishPick}
          />
        )}

        {stage === "type" && (
          <TypeStage
            key={retryKey || batchKeys.join("|")}
            items={retryKey ? retryItems : batch}
            initialIndex={retryKey ? 0 : typeIndex}
            onCursor={onTypeCursor}
            onDone={finishType}
            onTest={retryKey ? retryTest : undefined}
          />
        )}

        {stage === "spell" && (
          <SpellStage
            key={batchKeys.join("|")}
            items={batch}
            initialIndex={spellIndex}
            onCursor={onSpellCursor}
            onPass={(item) => {
              void completeNew(item);
              setDoneCount((c) => c + 1);
              setPassedKeys((keys) => [...keys, item.key]);
              // 拼错后当场拼对，就不必再回炉重练这个词
              setReflowKeys((keys) => keys.filter((k) => k !== item.key));
            }}
            onFail={(item) => {
              // 测试失败：回退到这个词的打字循环，练完由用户点「测试」
              setRetryKey(item.key);
              setSpellKey(item.key);
              setPhase("type");
            }}
            onDone={finishSpell}
          />
        )}

        {stage === "review" && (
          <ReviewStage
            key={reviewKey || "review"}
            items={reviewItems}
            initialIndex={reviewIndex}
            onCursor={onReviewCursor}
            onResult={onResult}
            onDone={() => setPhase("done")}
          />
        )}
      </div>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className={cn("mx-auto flex w-full max-w-content flex-col gap-6", pageGutter)}>
      {children}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex flex-col items-center gap-0.5">
      <span className="text-h3 text-foreground">{value}</span>
      <span className="text-caption text-muted">{label}</span>
    </span>
  );
}
