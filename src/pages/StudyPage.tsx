import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { FiwordsData } from "../hooks/useFiwords";
import type { WordEntry, Progress } from "../lib/types";
import type { Grade } from "../lib/srs/types";
import { buildTodayQueue } from "../lib/scheduler";
import { recordReview } from "../lib/study";
import { gradeForSpelling } from "../lib/spell";
import { GRADES } from "../config";
import { IconBack, IconFlip, IconCheck } from "../components/Icons";
import { t } from "../lib/i18n";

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

  const progressRef = useRef<Progress[]>(progress);
  progressRef.current = progress;

  const [queue, setQueue] = useState<SessionItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [lastLabel, setLastLabel] = useState<string>("");

  // 拼写模式相关
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string } | null>(null);
  const [locked, setLocked] = useState(false);

  const spellTest = settings?.spellTest ?? false;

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
    setInput("");
    setFeedback(null);
    setLocked(false);
  }, [buildSession]);

  useEffect(() => {
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 切换卡片时清拼写态
  useEffect(() => {
    setInput("");
    setFeedback(null);
    setLocked(false);
  }, [idx]);

  if (!settings || !activeWordbook) {
    return (
      <div className="page">
        <div className="empty">
          <p>{t("study.noBook")}</p>
          <button className="btn btn-primary" onClick={() => navigate("/wordbooks")}>
            {t("study.goSelectBook")}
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
          <div className="page-title">{t("study.roundDone")}</div>
          <div className="stat-row">
            <div className="stat"><div className="stat-num">{total}</div><div className="stat-label">{t("study.reviewTimes")}</div></div>
            <div className="stat"><div className="stat-num accent">{correct}</div><div className="stat-label">{t("study.correct")}</div></div>
            <div className="stat"><div className="stat-num">{acc}%</div><div className="stat-label">{t("study.accuracyRate")}</div></div>
          </div>
          <div className="row gap">
            <button className="btn btn-ghost" onClick={() => navigate("/")}>{t("study.backToday")}</button>
            <button className="btn btn-primary" onClick={start}>{t("study.again")}</button>
          </div>
        </div>
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="page">
        <div className="card hero center">
          <div className="page-title">{t("study.noTask")}</div>
          <p className="muted">{t("study.noTaskDesc")}</p>
          <button className="btn btn-primary" onClick={() => navigate("/")}>{t("study.backToday")}</button>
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

  const submitSpelling = () => {
    if (locked || !settings) return;
    const grade = gradeForSpelling(input, e.word, settings.spellTolerance);
    const correct = grade === 3 || grade === 2;
    setFeedback({
      correct,
      text: correct ? t("study.spellCorrect") : t("study.spellWrong", { word: e.word }),
    });
    setLocked(true);
    window.setTimeout(() => {
      setLocked(false);
      setInput("");
      setFeedback(null);
      handleGrade(grade);
    }, 850);
  };

  return (
    <div className="page study">
      <header className="study-head">
        <button className="icon-btn" onClick={() => navigate("/")} title={t("study.backToday")}>
          <IconBack />
        </button>
        <div className="study-progress">
          <div className="muted small">
            {t("study.progress", { i: Math.min(idx + 1, queue.length), n: queue.length })}
            {item.isNew ? t("study.isNew") : t("study.isReview")}
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: (idx / queue.length) * 100 + "%" }} />
          </div>
        </div>
      </header>

      {spellTest ? (
        <div className="flashcard">
          <div className="fc-top">{item.isNew ? t("study.isNew") : t("study.isReview")}</div>
          <div className="fc-meaning">{e.meaning}</div>
          {e.phonetic && <div className="fc-phon">{e.phonetic}</div>}
          <div className="spell-box">
            <input
              className="spell-input"
              autoFocus
              value={input}
              placeholder={t("study.spellPlaceholder")}
              disabled={locked}
              onChange={(ev) => setInput(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === "Enter") submitSpelling();
              }}
            />
            <button className="btn btn-primary" disabled={locked || !input.trim()} onClick={submitSpelling}>
              {t("study.spellSubmit")}
            </button>
          </div>
          {feedback && (
            <div className={"spell-feedback " + (feedback.correct ? "ok" : "bad")}>{feedback.text}</div>
          )}
        </div>
      ) : (
        <div className="flashcard" onClick={() => setFlipped(true)}>
          <div className="fc-top">{item.isNew ? t("study.isNew") : t("study.isReview")}</div>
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
              <IconFlip /> {t("study.showMeaning")}
            </button>
          ) : (
            <div className="fc-back">
              <div className="fc-meaning">{e.meaning}</div>
              {e.example && <div className="fc-example">“{e.example}”</div>}
              {e.exampleCn && <div className="fc-example-cn">{e.exampleCn}</div>}
            </div>
          )}
        </div>
      )}

      {!spellTest && flipped && (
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

      {lastLabel && <div className="muted center small">{t("study.nextInterval", { label: lastLabel })}</div>}
    </div>
  );
}
