import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { FiwordsData } from "../hooks/useFiwords";
import type { WordEntry, Progress } from "../lib/types";
import type { Grade } from "../lib/srs/types";
import { buildTodayQueue } from "../lib/scheduler";
import { recordReview } from "../lib/study";
import { GRADES } from "../config";
import { IconBack, IconFlip, IconCheck } from "../components/Icons";

interface Props {
  data: FiwordsData;
}

interface SessionItem {
  key: string;
  entry: WordEntry;
  isNew: boolean;
}

interface Result {
  word: string;
  grade: Grade;
  correct: boolean;
}

let KEY_SEQ = 0;

export function StudyPage({ data }: Props) {
  const navigate = useNavigate();
  const { settings, activeWordbook, progress } = data;
  const dataRef = useRef(data);
  dataRef.current = data;

  // 内存中的进度映射，便于"再学一轮"复用最新状态
  const progressRef = useRef<Progress[]>(progress);
  progressRef.current = progress;

  const [queue, setQueue] = useState<SessionItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [lastLabel, setLastLabel] = useState<string>("");

  const buildSession = useCallback((progressList: Progress[]): SessionItem[] => {
    const d = dataRef.current;
    if (!d.activeWordbook || !d.settings) return [];
    const q = buildTodayQueue(d.activeWordbook, d.settings, progressList);
    const items: SessionItem[] = [];
    for (const e of q.newWords) items.push({ key: "n" + KEY_SEQ++, entry: e, isNew: true });
    for (const e of q.reviewWords) items.push({ key: "r" + KEY_SEQ++, entry: e, isNew: false });
    return items;
  }, []);

  const start = useCallback(() => {
    setQueue(buildSession(progressRef.current));
    setIdx(0);
    setFlipped(false);
    setDone(false);
    setResults([]);
    setLastLabel("");
  }, [buildSession]);

  useEffect(() => {
    start();
    // 仅在挂载时构建一次；路由切回会重新挂载
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!settings || !activeWordbook) {
    return (
      <div className="page">
        <div className="empty">
          <p>没有可用词库</p>
          <button className="btn btn-primary" onClick={() => navigate("/wordbooks")}>
            去选词库
          </button>
        </div>
      </div>
    );
  }

  if (done) {
    const total = results.length;
    const correct = results.filter((r) => r.correct).length;
    const acc = total ? Math.round((correct / total) * 100) : 0;
    return (
      <div className="page">
        <div className="card hero center">
          <div className="big-check"><IconCheck size={48} /></div>
          <div className="page-title">本轮完成</div>
          <div className="stat-row">
            <div className="stat"><div className="stat-num">{total}</div><div className="stat-label">复习次数</div></div>
            <div className="stat"><div className="stat-num accent">{correct}</div><div className="stat-label">正确</div></div>
            <div className="stat"><div className="stat-num">{acc}%</div><div className="stat-label">正确率</div></div>
          </div>
          <div className="row gap">
            <button className="btn btn-ghost" onClick={() => navigate("/")}>返回今日</button>
            <button className="btn btn-primary" onClick={start}>再学一轮</button>
          </div>
        </div>
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="page">
        <div className="card hero center">
          <div className="page-title">今日无任务</div>
          <p className="muted">新词已按计划推进，且没有到期的复习。</p>
          <button className="btn btn-primary" onClick={() => navigate("/")}>返回今日</button>
        </div>
      </div>
    );
  }

  const item = queue[idx];
  const e = item.entry;

  const handleGrade = async (grade: Grade) => {
    const d = dataRef.current;
    if (!d.activeWordbook || !d.settings) return;
    const wbId = d.activeWordbook.id;
    const prev =
      progressRef.current.find((p) => p.wordbookId === wbId && p.wordId === e.word) ?? null;
    const outcome = await recordReview(d.activeWordbook, d.settings, e.word, grade, prev, item.isNew);

    // 同步内存进度
    let next = progressRef.current.filter((p) => !(p.wordbookId === wbId && p.wordId === e.word));
    next.push(outcome.progress);
    progressRef.current = next;

    setResults((r) => [...r, { word: e.word, grade, correct: outcome.correct }]);
    setLastLabel(outcome.nextIntervalLabel);

    let nextQueue = queue;
    if (outcome.requeueToday) {
      nextQueue = [...queue, { key: "x" + KEY_SEQ++, entry: e, isNew: false }];
      setQueue(nextQueue);
    }
    setFlipped(false);
    const ni = idx + 1;
    setIdx(ni);
    if (ni >= nextQueue.length) setDone(true);
  };

  return (
    <div className="page study">
      <header className="study-head">
        <button className="icon-btn" onClick={() => navigate("/")} title="返回">
          <IconBack />
        </button>
        <div className="study-progress">
          <div className="muted small">
            第 {Math.min(idx + 1, queue.length)} / {queue.length} 个
            {item.isNew ? "（新词）" : "（复习）"}
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: (idx / queue.length) * 100 + "%" }} />
          </div>
        </div>
      </header>

      <div className="flashcard" onClick={() => setFlipped(true)}>
        <div className="fc-top">{item.isNew ? "新词" : "复习"}</div>
        <div className="fc-word">{e.word}</div>
        {e.phonetic && <div className="fc-phon">{e.phonetic}</div>}
        {!flipped ? (
          <button
            className="btn btn-ghost fc-flip"
            onClick={(ev) => {
              ev.stopPropagation();
              setFlipped(true);
            }}
          >
            <IconFlip /> 看释义
          </button>
        ) : (
          <div className="fc-back">
            <div className="fc-meaning">{e.meaning}</div>
            {e.example && <div className="fc-example">“{e.example}”</div>}
            {e.exampleCn && <div className="fc-example-cn">{e.exampleCn}</div>}
          </div>
        )}
      </div>

      {flipped && (
        <div className="grade-row">
          {GRADES.map((g) => (
            <button
              key={g.value}
              className="grade-btn"
              style={{ borderColor: g.color, color: g.color }}
              onClick={() => handleGrade(g.value as Grade)}
            >
              <span className="grade-label">{g.label}</span>
              <span className="grade-hint">{g.hint}</span>
            </button>
          ))}
        </div>
      )}

      {lastLabel && <div className="muted center small">下次间隔：{lastLabel}</div>}
    </div>
  );
}
