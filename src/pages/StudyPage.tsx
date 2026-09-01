import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { FiwordsData } from "../hooks/useFiwords";
import type { WordEntry, Progress } from "../lib/types";
import type { Grade } from "../lib/srs/types";
import { buildTodayQueue } from "../lib/scheduler";
import { recordReview } from "../lib/study";
import { gradeForSpelling } from "../lib/spell";
import { speak } from "../lib/sound_speak";
import { playCorrect } from "../lib/sound";
import { saveSession, loadSession, clearSession, todayStr, type SessionItem } from "../lib/session";
import { Phonetic } from "../components/Phonetic";
import { RichText } from "../components/RichText";
import { NewWordPhase } from "../components/NewWordPhase";
import { ReviewPhase } from "../components/ReviewPhase";
import { SpellingPhase } from "../components/SpellingPhase";
import { ReinforcePhase } from "../components/ReinforcePhase";
import { StudyResults } from "../components/StudyResults";
import { VirtualKeyboard } from "../components/VirtualKeyboard";
import type { WordDrillHandle } from "../components/WordDrill";
import { IconBack, IconFlip, IconCheck } from "../components/Icons";
import { t } from "../lib/i18n";

interface Props {
  data: FiwordsData;
}

interface Result {
  word: string;
  grade: Grade;
  correct: boolean;
}

const NEW_GRADE: Grade = 1;
let KEY_SEQ = 0;

export function StudyPage({ data }: Props) {
  const navigate = useNavigate();
  const { settings, currentStudyWordbook, activeWordbooks, setCurrentStudyWordbook, progress } = data;
  const activeWordbook = currentStudyWordbook;
  const dataRef = useRef(data);
  dataRef.current = data;

  const progressRef = useRef<Progress[]>(progress);
  progressRef.current = progress;

  const rfNextRef = useRef<(() => void) | null>(null);
  const rfEnterRetestRef = useRef<(() => void) | null>(null);
  const rfInputRef = useRef("");
  const resetRfInput = () => { setRfInput(""); rfInputRef.current = ""; };
  const gradeRef = useRef<((g: Grade) => void) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const newWordRef = useRef<WordDrillHandle>(null);

  const [queue, setQueue] = useState<SessionItem[]>([]);
  const [idx, setIdx] = useState(0);
  const sessionDoneRef = useRef<Set<string>>(new Set());
  const [progressTick, setProgressTick] = useState(0);
  const bumpTick = () => setProgressTick((n) => n + 1);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [lastLabel, setLastLabel] = useState<string>("");

  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string } | null>(null);
  const [locked, setLocked] = useState(false);
  const [listenedOnce, setListenedOnce] = useState(false);

  const [reinforcing, setReinforcing] = useState(false);
  const [pendingGrade, setPendingGrade] = useState<Grade | null>(null);
  const [rfGhost, setRfGhost] = useState("");
  const [rfShake, setRfShake] = useState(false);
  const [rfInput, setRfInput] = useState("");
  const [rfInRetest, setRfInRetest] = useState(false);
  const [rfFeedback, setRfFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [rfLocked, setRfLocked] = useState(false);
  const [rfFromSpell, setRfFromSpell] = useState(false);

  const rawSpellTest = settings?.spellTest ?? true;
  const newWordMode = settings?.newWordMode ?? "normal";
  const isFormulaBook = activeWordbook?.kind === "formula";
  const spellTest = isFormulaBook ? false : rawSpellTest;

  const buildSession = useCallback((progressList: Progress[]): SessionItem[] => {
    const d = dataRef.current;
    if (!d.activeWordbook || !d.settings) return [];
    const q = buildTodayQueue(d.activeWordbook, d.settings, progressList);
    const items: SessionItem[] = [];
    for (const e of q.newWords) items.push({ key: "n" + KEY_SEQ++, entry: e, isNew: true });
    for (const e of q.reviewWords) items.push({ key: "r" + KEY_SEQ++, entry: e, isNew: false });
    return items;
  }, []);

  const resetUI = useCallback(() => {
    setFlipped(false);
    setLastLabel("");
    setInput("");
    setFeedback(null);
    setLocked(false);
    setReinforcing(false);
    setPendingGrade(null);
    setListenedOnce(false);
    resetRfInput();
    setRfGhost("");
    setRfShake(false);
    setRfInRetest(false);
    setRfFeedback(null);
    setRfLocked(false);
    setRfFromSpell(false);
  }, []);

  const startFresh = useCallback(() => {
    const wbId = dataRef.current.activeWordbook?.id;
    if (wbId) clearSession(wbId);
    setQueue(buildSession(progressRef.current));
    setIdx(0);
    sessionDoneRef.current = new Set();
    setDone(false);
    setResults([]);
    resetUI();
  }, [buildSession, resetUI]);

  const startOrResume = useCallback(() => {
    const wbId = dataRef.current.activeWordbook?.id;
    if (wbId) {
      const saved = loadSession(wbId);
      if (saved && saved.queue.length > 0) {
        setQueue(saved.queue);
        setIdx(saved.idx);
        sessionDoneRef.current = new Set(saved.doneWords);
        setDone(saved.done);
        setResults(saved.results);
        resetUI();
        bumpTick();
        return;
      }
    }
    startFresh();
  }, [buildSession, resetUI, startFresh]);

  useEffect(() => { startOrResume(); }, []);

  useEffect(() => {
    if (!currentStudyWordbook) return;
    startOrResume();
  }, [currentStudyWordbook?.id]);

  useEffect(() => {
    if (!activeWordbook || queue.length === 0) return;
    saveSession(activeWordbook.id, {
      date: todayStr(),
      queue,
      idx,
      doneWords: [...sessionDoneRef.current],
      done,
      results,
    });
  }, [queue, idx, done, results, progressTick, activeWordbook]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const s = dataRef.current.settings;
      if (!s) return;
      const key = s.modeToggleHotkey || "F2";
      const match = key.length === 1 ? e.key.toLowerCase() === key.toLowerCase() : e.key === key;
      if (match) {
        e.preventDefault();
        const toType = s.newWordMode !== "type";
        dataRef.current.updateSettings({ newWordMode: toType ? "type" : "normal" });
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (spellTest || reinforcing) return;
    const handler = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const idx_ = "qwer".indexOf(ev.key.toLowerCase());
      if (idx_ < 0) return;
      ev.preventDefault();
      const it = queue[idx];
      if (!it || it.isNew) return;
      const fn = gradeRef.current;
      if (fn) fn(idx_ as Grade);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [spellTest, reinforcing, queue, idx]);

  useEffect(() => {
    setInput("");
    setFeedback(null);
    setLocked(false);
    setFlipped(false);
    setReinforcing(false);
    setPendingGrade(null);
    setListenedOnce(false);
    resetRfInput();
    setRfGhost("");
    setRfShake(false);
    setRfInRetest(false);
    setRfFeedback(null);
    setRfLocked(false);
    setRfFromSpell(false);
  }, [idx]);

  useEffect(() => {
    const it = queue[idx];
    if (!it || it.isNew) return;
    if (reinforcing) return;
    if (!spellTest || locked) return;
    inputRef.current?.focus();
  }, [idx, spellTest, locked, queue, reinforcing]);

  useEffect(() => {
    if (!reinforcing || newWordMode !== "type" || rfInRetest) return;
    const handler = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === "Backspace") { ev.preventDefault(); setRfGhost((v) => v.slice(0, -1)); return; }
      if (ev.key.length === 1) { ev.preventDefault(); setRfGhost((v) => v + ev.key); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [reinforcing, newWordMode, rfInRetest]);

  useEffect(() => {
    if (!reinforcing || newWordMode !== "type") return;
    const it = queue[idx];
    if (!it) return;
    const target = it.entry.word;
    const chars = target.split("");
    if (rfGhost.length < chars.length) return;
    const allCorrect = chars.every((c, i) => (rfGhost[i] ?? "").toLowerCase() === c.toLowerCase());
    if (allCorrect) {
      const tm = window.setTimeout(() => setRfGhost(""), 350);
      return () => window.clearTimeout(tm);
    }
    setRfShake(true);
    const tm = window.setTimeout(() => setRfShake(false), 450);
    return () => window.clearTimeout(tm);
  }, [reinforcing, newWordMode, rfGhost, queue, idx]);

  useEffect(() => {
    if (!reinforcing || rfInRetest) return;
    const handler = (ev: KeyboardEvent) => {
      if (ev.key !== "Enter" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      ev.preventDefault();
      if (rfFromSpell) rfEnterRetestRef.current?.();
      else rfNextRef.current?.();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [reinforcing, rfFromSpell, rfInRetest]);

  const advanceSpeakRef = useRef(true);
  useEffect(() => {
    if (!settings?.autoSpeak) return;
    if (!advanceSpeakRef.current) { advanceSpeakRef.current = true; return; }
    const it = queue[idx];
    if (!it || it.isNew || reinforcing) return;
    speak(it.entry.word, { rate: settings.speechRate ?? 1 });
  }, [idx, reinforcing, queue, settings?.autoSpeak]);

  const onSettled = () => {
    if (!settings?.autoSpeak) return;
    const it = queue[idx];
    if (!it || it.isNew || reinforcing) return;
    speak(it.entry.word, { rate: settings.speechRate ?? 1 });
  };

  const doneCount = sessionDoneRef.current.size;
  const isWordDone = (word: string) => sessionDoneRef.current.has(word);

  if (!settings || !activeWordbook) {
    return (
      <div className="page">
        <div className="empty">
          <p>{t("study.noBook")}</p>
          <button className="btn btn-primary" onClick={() => navigate("/wordbooks")}>{t("study.goSelectBook")}</button>
        </div>
      </div>
    );
  }

  if (done) {
    return <StudyResults results={results} onAgain={startFresh} />;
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

  const recordAndAdvance = async (it: SessionItem, grade: Grade) => {
    const d = dataRef.current;
    if (!d.activeWordbook || !d.settings) return;
    const autoAdv = d.settings.autoAdvance !== false;

    if (sessionDoneRef.current.has(it.entry.word)) {
      if (autoAdv) {
        const ni = idx + 1;
        setIdx(ni);
        if (ni >= queue.length) setDone(true);
      }
      return;
    }

    const wbId = d.activeWordbook.id;
    const prev = progressRef.current.find((p) => p.wordbookId === wbId && p.wordId === it.entry.word) ?? null;
    const outcome = await recordReview(d.activeWordbook, d.settings, it.entry.word, grade, prev, it.isNew);

    let next = progressRef.current.filter((p) => !(p.wordbookId === wbId && p.wordId === it.entry.word));
    next.push(outcome.progress);
    progressRef.current = next;

    sessionDoneRef.current = new Set(sessionDoneRef.current).add(it.entry.word);
    bumpTick();
    playCorrect();

    setResults((r) => [...r, { word: it.entry.word, grade, correct: outcome.correct }]);
    setLastLabel(outcome.nextIntervalLabel);

    let nextQueue = queue;
    if (outcome.requeueToday) {
      nextQueue = [...queue, { key: "x" + KEY_SEQ++, entry: it.entry, isNew: false }];
      setQueue(nextQueue);
    }
    setReinforcing(false);
    setPendingGrade(null);
    resetRfInput();
    setRfFeedback(null);
    setRfLocked(false);
    setRfFromSpell(false);
    setFlipped(false);
    if (autoAdv) {
      const ni = idx + 1;
      setIdx(ni);
      if (ni >= nextQueue.length) setDone(true);
    }
  };

  const onNewDone = () => recordAndAdvance(item, NEW_GRADE);

  const handleGrade = (grade: Grade) => {
    const passed = spellTest ? grade >= 3 : grade >= 2;
    if (passed) {
      recordAndAdvance(item, grade);
    } else {
      setPendingGrade(grade);
      setReinforcing(true);
      setRfFromSpell(spellTest);
      resetRfInput();
      setRfFeedback(null);
      setRfLocked(false);
        }
  };
  gradeRef.current = handleGrade;

  const showKeyboard = (() => {
    if (!item) return false;
    if (item.isNew && newWordMode === "type") return true;
    if (!item.isNew && spellTest && !reinforcing) return true;
    if (!item.isNew && reinforcing && newWordMode === "type" && !rfInRetest && !rfFromSpell) return true;
    if (!item.isNew && reinforcing && rfFromSpell && rfInRetest) return true;
    return false;
  })();

  const vkOnKey = (k: string) => {
    if (!item) return;
    if (item.isNew && newWordMode === "type") {
      newWordRef.current?.injectKey(k);
      return;
    }
    if (!item.isNew && spellTest && !reinforcing && !locked) {
      setInput((v) => v + k);
      return;
    }
    if (!item.isNew && reinforcing && newWordMode === "type" && !rfInRetest && !rfFromSpell) {
      setRfGhost((v) => v + k);
      return;
    }
    if (!item.isNew && reinforcing && rfFromSpell && rfInRetest && !rfLocked) {
      const v = rfInputRef.current + k;
      setRfInput(v);
      rfInputRef.current = v;
      return;
    }
  };

  const vkOnBackspace = () => {
    if (!item) return;
    if (item.isNew && newWordMode === "type") {
      newWordRef.current?.injectBackspace();
      return;
    }
    if (!item.isNew && spellTest && !reinforcing && !locked) {
      setInput((v) => v.slice(0, -1));
      return;
    }
    if (!item.isNew && reinforcing && newWordMode === "type" && !rfInRetest && !rfFromSpell) {
      setRfGhost((v) => v.slice(0, -1));
      return;
    }
    if (!item.isNew && reinforcing && rfFromSpell && rfInRetest && !rfLocked) {
      const v = rfInputRef.current.slice(0, -1);
      setRfInput(v);
      rfInputRef.current = v;
      return;
    }
  };

  const vkOnEnter = () => {
    if (!item) return;
    if (item.isNew && newWordMode === "type") {
      onNewDone();
      return;
    }
    if (!item.isNew && spellTest && !reinforcing) {
      submitSpelling();
      return;
    }
    if (!item.isNew && reinforcing && rfFromSpell && !rfInRetest) {
      setRfInRetest(true);
      resetRfInput();
      setRfFeedback(null);
      return;
    }
    if (!item.isNew && reinforcing && rfFromSpell && rfInRetest) {
      retestSpelling();
      return;
    }
    if (!item.isNew && reinforcing && !rfFromSpell && !rfInRetest) {
      rfNextRef.current?.();
      return;
    }
  };

  const listen = () => {
    setListenedOnce(true);
    if (settings) speak(e.word, { rate: settings.speechRate });
  };

  const submitSpelling = () => {
    if (locked || !settings) return;
    const rawGrade = gradeForSpelling(input, e.word, settings.spellTolerance);
    const grade = listenedOnce && rawGrade > 2 ? 2 : rawGrade;
    const correct = grade === 3 || grade === 2;
    let text: string;
    if (grade === 3) text = t("study.spellCorrect");
    else if (grade === 2) text = listenedOnce && rawGrade === 3 ? t("study.spellCorrectListened") : t("study.spellPassRetry");
    else text = t("study.spellWrong", { word: e.word });
    setFeedback({ correct, text });
    setLocked(true);
    window.setTimeout(() => {
      setLocked(false); setInput(""); setFeedback(null);
      handleGrade(grade);
    }, 850);
  };

  const retestSpelling = () => {
    if (rfLocked || pendingGrade === null || !settings) return;
    const val = rfInputRef.current.trim();
    if (!val) return;
    const rawGrade = gradeForSpelling(val, e.word, settings.spellTolerance);
    if (rawGrade >= 2) {
      setRfFeedback({ ok: true, text: rawGrade === 3 ? t("study.rfPass") : t("study.spellPassRetry") });
      setRfLocked(true);
      const g = pendingGrade;
      window.setTimeout(() => recordAndAdvance(item, g), 650);
    } else {
      setRfFeedback({ ok: false, text: t("study.rfWrongLoop") });
      window.setTimeout(() => { setRfInRetest(false); setRfFeedback(null); }, 800);
    }
  };

  const remaining = queue.slice(idx).reduce(
    (acc, it) => { if (it.isNew) acc.new++; else acc.review++; return acc; },
    { new: 0, review: 0 },
  );

  const sharedShell = {
    shellTotal: queue.length,
    shellDone: doneCount,
    shellPos: idx,
    remainingNew: remaining.new,
    remainingReview: remaining.review,
    currentBook: activeWordbook,
    books: activeWordbooks,
    onSwitchBook: setCurrentStudyWordbook,
    canGoPrev: idx > 0,
    canGoNext: idx < queue.length - 1,
    onGoPrev: () => { advanceSpeakRef.current = false; setIdx((i) => Math.max(0, i - 1)); },
    onGoNext: () => { advanceSpeakRef.current = false; setIdx((i) => Math.min(queue.length - 1, i + 1)); },
    prevEntry: idx > 0 ? queue[idx - 1].entry : null,
    nextEntry: idx < queue.length - 1 ? queue[idx + 1].entry : null,
    onSettled,
    drillMode: newWordMode,
    prevDone: idx > 0 ? isWordDone(queue[idx - 1].entry.word) : false,
    nextDone: idx < queue.length - 1 ? isWordDone(queue[idx + 1].entry.word) : false,
  };

  if (!item.isNew && reinforcing && pendingGrade !== null) {
    rfNextRef.current = () => recordAndAdvance(item, pendingGrade!);
    rfEnterRetestRef.current = () => { setRfInRetest(true); resetRfInput(); setRfFeedback(null); };
    return (
      <ReinforcePhase
        entry={e}
        pendingGrade={pendingGrade!}
        speechRate={settings.speechRate ?? 1}
        newWordMode={newWordMode}
        isFormulaBook={isFormulaBook}
        rfFromSpell={rfFromSpell}
        rfGhost={rfGhost} rfShake={rfShake}
        rfInput={rfInput} rfInRetest={rfInRetest}
        rfFeedback={rfFeedback} rfLocked={rfLocked}
        lastLabel={lastLabel}
        onRfGhost={setRfGhost}
        onRfInput={(v) => { setRfInput(v); rfInputRef.current = v; }}
        onRetest={retestSpelling}
        onNext={() => recordAndAdvance(item, pendingGrade!)}
        onEnterRetest={() => { setRfInRetest(true); resetRfInput(); setRfFeedback(null); }}
        onExitRetest={() => { setRfInRetest(false); resetRfInput(); setRfFeedback(null); }}
        keyboard={
          <VirtualKeyboard
            visible={showKeyboard}
            onKey={vkOnKey}
            onBackspace={vkOnBackspace}
            onEnter={vkOnEnter}
          />
        }
        {...sharedShell}
      />
    );
  }

  if (item.isNew) {
    return (
      <NewWordPhase
        ref={newWordRef}
        wordKey={item.key}
        entry={e}
        mode={newWordMode}
        autoSpeak={settings.autoSpeak ?? true}
        speechRate={settings.speechRate ?? 1}
        onDone={onNewDone}
        done={isWordDone(e.word)}
        isFormulaBook={isFormulaBook}
        newWordMode={newWordMode}
        onSetMode={(m) => data.updateSettings({ newWordMode: m })}
        modeHotkey={settings?.modeToggleHotkey || "F2"}
        lastLabel={lastLabel}
        keyboard={
          <VirtualKeyboard
            visible={showKeyboard}
            onKey={vkOnKey}
            onBackspace={vkOnBackspace}
            onEnter={vkOnEnter}
          />
        }
        {...sharedShell}
      />
    );
  }

  if (!spellTest) {
    return (
      <ReviewPhase
        entry={e}
        speechRate={settings.speechRate ?? 1}
        onGrade={handleGrade}
        lastLabel={lastLabel}
        isFormulaBook={isFormulaBook}
        keyboard={
          <VirtualKeyboard
            visible={showKeyboard}
            onKey={vkOnKey}
            onBackspace={vkOnBackspace}
            onEnter={vkOnEnter}
          />
        }
        {...sharedShell}
      />
    );
  }

  return (
    <SpellingPhase
      entry={e}
      speechRate={settings.speechRate ?? 1}
      input={input} locked={locked}
      feedback={feedback} listenedOnce={listenedOnce}
      lastLabel={lastLabel}
      onInput={setInput}
      onSubmit={submitSpelling}
      onListen={listen}
      keyboard={
        <VirtualKeyboard
          visible={showKeyboard}
          onKey={vkOnKey}
          onBackspace={vkOnBackspace}
          onEnter={vkOnEnter}
        />
      }
      {...sharedShell}
    />
  );
}
