import { playFeedback } from "@/features/sound/feedback";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageTemplate, type PageTemplateOption } from "@/app/PageTemplate";
import { WordCard } from "@/ui/word-card";
import { buildQuizOptions, quizSeed } from "@/lib/challenge/quiz";
import { useSimilarMap } from "@/lib/similar";
import { speakWord } from "@/lib/speech";
import { useWordbooks } from "@/stores/wordbooks";
import { prefersReducedMotion } from "@/modules/theme-reveal/theme-reveal";
import type { QueueItem } from "@/stores/study";

/** 抽一个 32 位随机种子：每次进入这一批都重排选项 */
function newSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

/** 答对后卡片展开的时长：展开完再把正确项换成「下一个」 */
const REVEAL_MS = 700;
/** 预输入的最短停留：至少让展开动画走完才切题，连点不会把动画剪断 */
const MIN_REVEAL_MS = 420;

/**
 * 新词第一步：看英文选中文释义。
 *
 * 出题与判定完全复用挑战页那一套：选错的选项当场划掉，第一次选错就把词排到队尾，
 * 可以接着选到对为止。答对之后卡片原地展开成中英卡，三个错项原地淡出，
 * 选对的那一格原地变成「下一个」—— 卡片、选项的位置全程不动。
 */
export function PickStage({
  items,
  initialQueue,
  initialRound = 0,
  onCursor,
  onDone,
}: {
  items: QueueItem[];
  /** 断点续做时剩下的队列（含答错排到队尾的词）；不传则按整批重新开始 */
  initialQueue?: string[];
  initialRound?: number;
  /** 队列或轮次一变就上报，外层据此落快照 */
  onCursor?: (queue: string[], round: number) => void;
  onDone: () => void;
}) {
  const wordbooks = useWordbooks((s) => s.wordbooks);
  const soundEnabled = useWordbooks((s) => s.settings.soundEnabled);
  const similarMap = useSimilarMap();

  const [seed] = useState(newSeed);
  const [queue, setQueue] = useState(() =>
    initialQueue && initialQueue.length ? initialQueue : items.map((i) => i.key),
  );
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  /** 出到第几题：选项按它派生，同一个词重来一次也会换一批选项 */
  const [round, setRound] = useState(initialRound);
  /** 卡片展开完才把正确项换成「下一个」，免得答题反馈一闪而过 */
  const [actionReady, setActionReady] = useState(false);
  /** 答对那一刻的时间，用来给预输入节流 */
  const solvedAtRef = useRef(0);
  /** 排队中的切题定时器 */
  const nextTimerRef = useRef<number | null>(null);

  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items]);
  const currentKey = queue[0];
  const item = currentKey === undefined ? undefined : byKey.get(currentKey);
  const wb = useMemo(
    () => (item ? wordbooks.find((b) => b.id === item.wordbookId) : undefined),
    [wordbooks, item],
  );

  const options = useMemo(() => {
    if (!item || !wb) return [];
    return buildQuizOptions(item.entry, wb.entries, quizSeed(seed, 0, round), similarMap);
  }, [item, wb, seed, round, similarMap]);

  const next = () => {
    const rest = queue.slice(1);
    setQueue(rest);
    setWrongIds([]);
    setSolved(false);
    setActionReady(false);
    setRound((r) => r + 1);
    if (!rest.length) onDone();
  };

  const onPick = (id: string) => {
    if (!currentKey) return;
    const opt = options.find((o) => o.id === id);
    if (!opt) return;

    // 答对之后正确项就是「下一个」，错项已经淡出，点它们没反应
    if (solved) {
      // 预输入：答对的瞬间再点同一格就能过，但展开动画至少要走完，
      // 点得再快也只在 MIN_REVEAL_MS 到点时切题，不会把动画剪断
      if (opt.correct) {
        const left = MIN_REVEAL_MS - (performance.now() - solvedAtRef.current);
        if (left <= 0) {
          next();
        } else if (nextTimerRef.current === null) {
          nextTimerRef.current = window.setTimeout(() => {
            nextTimerRef.current = null;
            next();
          }, left);
        }
      }
      return;
    }

    if (wrongIds.includes(id)) return;
    if (soundEnabled) playFeedback(opt.correct);
    if (opt.correct) {
      solvedAtRef.current = performance.now();
      setSolved(true);
      if (prefersReducedMotion()) setActionReady(true);
      return;
    }


    if (wrongIds.length === 0) setQueue((prev) => [...prev, currentKey]);
    setWrongIds((prev) => [...prev, id]);
  };

  useEffect(() => {
    if (!solved || actionReady) return;
    const timer = window.setTimeout(() => setActionReady(true), REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [solved, actionReady]);

  // 排队中的切题定时器在卸载时清掉，免得卸载后还去推队列
  useEffect(
    () => () => {
      if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    onCursor?.(queue, round);
  }, [queue, round, onCursor]);

  // 自动朗读：进入一个新词读一遍，答对之后再读一遍
  const currentWord = item?.entry.word;
  useEffect(() => {
    if (!currentWord || !soundEnabled) return;
    speakWord(currentWord);
  }, [currentWord, soundEnabled]);

  useEffect(() => {
    if (!solved || !currentWord || !soundEnabled) return;
    speakWord(currentWord);
  }, [solved, currentWord, soundEnabled]);

  if (!item) return null;

  const optionViews: PageTemplateOption[] = options.map((o) => ({
    id: o.id,
    kind: "cn",
    pos: actionReady && o.correct ? undefined : o.pos,
    label: actionReady && o.correct ? "下一个" : o.label,
    state: wrongIds.includes(o.id)
      ? "wrong"
      : !solved
        ? "idle"
        : o.correct
          ? actionReady
            ? "action"
            : "correct"
          : "dim",
    out: solved && !o.correct,
  }));

  return (
    <PageTemplate
      options={optionViews}
      onPick={onPick}
      card={
        <WordCard
          key={`${currentKey}:${round}`}
          variant="both"
          reveal={solved}
          word={item.entry.word}
          phonetic={item.entry.phonetic}
          meaning={item.entry.meaning}
        />
      }
    />
  );
}
