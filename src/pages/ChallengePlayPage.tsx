import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PageTemplate, type PageTemplateOption } from "@/app/PageTemplate";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Icon } from "@/ui/icon";
import { WordCard } from "@/ui/word-card";
import { buildQuizOptions, mulberry32, quizSeed, shuffle } from "@/lib/challenge/quiz";
import { useSimilarMap } from "@/lib/similar";
import { getChallengeGroups, markChallengeGroupDone } from "@/lib/storage/challenge";
import { speakWord } from "@/lib/speech";
import { IS_PORTRAIT, pageGutter } from "@/app/layout";
import { useWordbooks } from "@/stores/wordbooks";
import { useUi } from "@/stores/ui";
import { wordKey, type ChallengeGroups, type WordEntry } from "@/lib/types";
import { cn } from "@/lib/utils";

/** 抽一个 32 位随机种子：每次进页面（或重开一局）都重排题序用 */
function newSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

/**
 * 挑战答题页：看英文选中文，答对才过，答错的词排到队尾再来，直到全部答对。
 *
 * 所以没有「结果页」——结束条件就是队列清空，不是做完 N 题。
 * 队里存的是归一化词形，同一个词可能同时出现两次（正在答的这一次 + 排到队尾的那一次）。
 * 本题选错的选项当场划掉，可以接着选到对为止。
 * 题序与选项都不落库：每次进页面抽一个新种子重排，同一个组每次进去都是新的顺序。
 */
export function ChallengePlayPage() {
  const { wordbookId = "", groupIndex = "0" } = useParams();
  const navigate = useNavigate();
  const groupNo = Math.max(0, Math.floor(Number(groupIndex)) || 0);

  const ready = useWordbooks((s) => s.ready);
  const wordbooks = useWordbooks((s) => s.wordbooks);
  const init = useWordbooks((s) => s.init);
  /** 答对后停留多久再进下一题，设置页可调 */
  const autoNextMs = useWordbooks((s) => s.settings.challengeAutoNextMs);
  const soundEnabled = useWordbooks((s) => s.settings.soundEnabled);
  const setHeaderHint = useUi((s) => s.setHeaderHint);
  /** 形近词索引：干扰项优先取形近词，逼着把词形和释义对应准 */
  const similarMap = useSimilarMap();

  const [record, setRecord] = useState<ChallengeGroups | null>(null);
  const [loading, setLoading] = useState(true);
  /** 待答队列：答对出队，答错排到队尾 */
  const [queue, setQueue] = useState<string[]>([]);
  /** 本题已选错的选项 id：标红划掉，选对之前可以继续选 */
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  /** 整组答对（队列清空）。由「队列从有到无」推出来，不能在开局的空队列上误判 */
  const [finished, setFinished] = useState(false);
  /** 上一轮的队列长度：开局时队列还是空的，靠它区分「没开始」和「做完了」 */
  const prevLenRef = useRef(0);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void getChallengeGroups(wordbookId).then((r) => {
      if (!alive) return;
      setRecord(r ?? null);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [wordbookId]);

  const wb = useMemo(
    () => wordbooks.find((b) => b.id === wordbookId) ?? null,
    [wordbooks, wordbookId],
  );

  useEffect(() => {
    setHeaderHint(wb?.name ?? null);
  }, [wb, setHeaderHint]);

  // 离开这一页就把副标题还空，免得顶栏一直挂着上一本词库名
  useEffect(() => () => setHeaderHint(null), [setHeaderHint]);

  const entryIndex = useMemo(() => {
    const map = new Map<string, WordEntry>();
    for (const e of wb?.entries ?? []) {
      const k = wordKey(e.word);
      if (k && !map.has(k)) map.set(k, e);
    }
    return map;
  }, [wb]);

  /** 本组的词形集合（归一化），出题顺序在下面按本轮种子重新打乱 */
  const baseKeys = useMemo(
    () => (record?.groups[groupNo]?.keys ?? []).filter((k) => entryIndex.has(k)),
    [record, groupNo, entryIndex],
  );

  /** 每个词在本组里的固定序号：选项按它派生，同一个词本轮问几次都是同一批选项 */
  const keyOrder = useMemo(() => {
    const order = new Map<string, number>();
    baseKeys.forEach((k, i) => {
      if (!order.has(k)) order.set(k, i);
    });
    return order;
  }, [baseKeys]);

  // 本轮种子：每次进页面抽一个，题序与选项都跟着重排，同一个组不再固定成同一套
  const [sessionSeed, setSessionSeed] = useState(newSeed);

  /** 本轮题序：本组词形按本轮种子洗牌 */
  const orderedKeys = useMemo(
    () => shuffle(baseKeys, mulberry32(sessionSeed)),
    [baseKeys, sessionSeed],
  );

  // 换组、词库数据变了或重开一局，整局从头来
  useEffect(() => {
    prevLenRef.current = 0;
    setQueue(orderedKeys);
    setWrongIds([]);
    setSolved(false);
    setFinished(false);
  }, [orderedKeys]);

  const total = baseKeys.length;
  const currentKey = queue[0];
  const entry = currentKey === undefined ? undefined : entryIndex.get(currentKey);
  const done = finished;
  /** 还没答对的不同词形数量 —— 同一个词排到队尾算同一份，剩余因此不会虚涨 */
  const remaining = new Set(queue).size;
  /** 和打卡页同一套进度条：已完成比例（含排到队尾重问的词，不虚增） */
  const percent = total ? Math.round(((total - remaining) / total) * 100) : 0;

  // 自动朗读：每换到新词读一遍（只读开始这一次，答对不重复）
  const currentWord = entry?.word;
  useEffect(() => {
    if (!currentWord || !soundEnabled) return;
    speakWord(currentWord);
  }, [currentWord, soundEnabled]);

  const options = useMemo(() => {
    if (!entry || !wb || currentKey === undefined) return [];
    // 选项种子按「本轮种子 + 这个词在本组的固定序号」取：本轮内同一个词问几次都是同一批，
    // 换一轮种子整批重来，所以每次进页面选项顺序也不同
    return buildQuizOptions(
      entry,
      wb.entries,
      quizSeed(sessionSeed, groupNo, keyOrder.get(currentKey) ?? 0),
      similarMap,
    );
  }, [entry, wb, groupNo, currentKey, keyOrder, sessionSeed, similarMap]);

  const advance = useCallback(() => {
    setQueue((prev) => prev.slice(1));
    setWrongIds([]);
    setSolved(false);
  }, []);

  useEffect(() => {
    if (!solved) return;
    const timer = window.setTimeout(advance, autoNextMs);
    return () => window.clearTimeout(timer);
  }, [solved, advance, autoNextMs]);

  // 队列从有到无 = 整组答对。开局那次 queue 本来就是空的，所以用上一轮长度兜住，
  // 不然一进页面就会把这组误标成完成。标记完成是幂等的，重复进来不会反复写库。
  useEffect(() => {
    const wasRunning = prevLenRef.current > 0;
    prevLenRef.current = queue.length;
    if (!wasRunning || queue.length > 0 || total === 0) return;
    setFinished(true);
    void markChallengeGroupDone(wordbookId, groupNo);
  }, [queue.length, total, wordbookId, groupNo]);

  const onPick = (id: string) => {
    if (solved || done || currentKey === undefined) return;
    const opt = options.find((o) => o.id === id);
    if (!opt) return;

    if (opt.correct) {
      setSolved(true);
      return;
    }
    if (wrongIds.includes(id)) return;

    // 第一次错就把这个词排到队尾，答对之后它还会再出现一次
    if (wrongIds.length === 0) setQueue((prev) => [...prev, currentKey]);
    setWrongIds((prev) => [...prev, id]);
  };

  const restart = () => {
    // 重开一局也重新打乱：换种子后题序与选项整批重排，下面的 effect 顺带重置整局状态
    setSessionSeed(newSeed());
  };

  if (loading || !ready) {
    return (
      <Shell>
        <Card className="items-center gap-2 py-14 text-center">
          <Icon name="rotate" size={22} className="text-muted" />
          <p className="text-caption text-muted">正在准备这一组…</p>
        </Card>
      </Shell>
    );
  }

  if (!record || !total) {
    return (
      <Shell>
        <Card className="items-center gap-3 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted">
            <Icon name="alert" size={28} />
          </span>
          <p className="text-h4">这一组没有题目</p>
          <p className="max-w-prose text-caption text-muted">
            分组数据可能已被清掉或词数不够。回挑战页重新分组再试。
          </p>
          <Button className="mt-1" onClick={() => navigate("/challenge")}>
            返回分组
          </Button>
        </Card>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell>
        <Card className="items-center gap-3 py-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted">
            <Icon name="check" size={28} />
          </span>
          <p className="text-h3">本组全部答对</p>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            <Button onClick={restart}>
              <Icon name="rotate" size={16} />
              再来一遍
            </Button>
            <Button variant="outline" onClick={() => navigate("/challenge")}>
              返回分组
            </Button>
          </div>
        </Card>
      </Shell>
    );
  }

  const optionViews: PageTemplateOption[] = options.map((o) => ({
    id: o.id,
    kind: "cn",
    pos: o.pos,
    label: o.label,
    // 选错只标红选错的那项，正确项留到选对才亮 —— 否则一眼看到答案就没法接着选了
    state: wrongIds.includes(o.id)
      ? "wrong"
      : !solved
        ? "idle"
        : o.correct
          ? "correct"
          : "dim",
  }));

  return (
    <div className="relative flex h-full flex-col">
      {/* 和打卡页一致的进度条：顶部只占 6px，卡片与选项的可用高度因此对齐 */}
      <header className={cn(pageGutter, "shrink-0 pb-0")}>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-base"
            style={{ width: `${percent}%` }}
          />
        </div>
      </header>

      {/* 竖版有底部导航可回挑战页；横版把返回键浮在页边，不占顶部高度 */}
      {IS_PORTRAIT ? null : (
        <Button
          size="sm"
          variant="ghost"
          iconOnly
          aria-label="返回分组"
          onClick={() => navigate("/challenge")}
          className="absolute left-4 top-4 z-10"
        >
          <Icon name="chevronLeft" size={18} />
        </Button>
      )}

      <div className="min-h-0 flex-1">
        <PageTemplate
          options={optionViews}
          onPick={onPick}
          card={
            <WordCard
              variant="en"
              word={entry?.word ?? ""}
              phonetic={entry?.phonetic}
            />
          }
        />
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
