import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { FiwordsData } from "../hooks/useFiwords";
import type { WordEntry } from "../lib/types";
import { findConfusables } from "../lib/challenge/confusable";
import { playCorrect, playWrong } from "../lib/sound";
import { speak } from "../lib/sound_speak";
import { IconCheck, IconBooks } from "../components/Icons";
import { Phonetic } from "../components/Phonetic";
import { t } from "../lib/i18n";

interface Props {
  data: FiwordsData;
}

interface Option {
  value: string;
  correct: boolean;
}

interface Question {
  entry: WordEntry;
  type: "cn-en" | "en-cn";
  prompt: string;
  options: Option[];
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildQuestions(group: WordEntry[], pool: WordEntry[]): Question[] {
  return group.map((entry) => {
    const type: "cn-en" | "en-cn" = Math.random() < 0.5 ? "cn-en" : "en-cn";
    if (type === "cn-en") {
      const correctVal = entry.word;
      const conf = findConfusables(correctVal, pool, 3).map((e) => e.word);
      const set = new Set<string>(conf.filter((w) => w.toLowerCase() !== correctVal.toLowerCase()));
      while (set.size < 3) {
        const r = pool[Math.floor(Math.random() * pool.length)];
        if (r.word.toLowerCase() !== correctVal.toLowerCase()) set.add(r.word);
      }
      const options = shuffle([{ value: correctVal, correct: true }, ...[...set].map((v) => ({ value: v, correct: false }))]);
      return { entry, type, prompt: entry.meaning, options };
    } else {
      const correctVal = entry.meaning;
      const conf = findConfusables(entry.word, pool, 3).map((e) => e.meaning);
      const set = new Set<string>(conf.filter((m) => m !== correctVal));
      while (set.size < 3) {
        const r = pool[Math.floor(Math.random() * pool.length)];
        if (r.meaning !== correctVal) set.add(r.meaning);
      }
      const options = shuffle([{ value: correctVal, correct: true }, ...[...set].map((v) => ({ value: v, correct: false }))]);
      return { entry, type, prompt: entry.word, options };
    }
  });
}

function sliceGroups(entries: WordEntry[], step: number): WordEntry[][] {
  const out: WordEntry[][] = [];
  for (let i = 0; i < entries.length; i += step) {
    out.push(entries.slice(i, i + step));
  }
  return out;
}

export function ChallengePage({ data }: Props) {
  const navigate = useNavigate();
  const { bookId } = useParams();
  const { wordbooks, settings, updateSettings } = data;
  const challengeBooks = wordbooks.filter((w) => w.kind !== "formula");

  const book = useMemo(() => {
    if (bookId) return wordbooks.find((w) => w.id === bookId) ?? null;
    return null;
  }, [bookId, wordbooks]);

  const step = Math.max(1, Math.min(settings?.challengeGroupSize ?? 40, 40));

  const hotkeys = (settings?.challengeHotkeys || "qwer").toLowerCase().slice(0, 4).split("");

  const fullGroups = useMemo(() => (book ? sliceGroups(book.entries, step) : []), [book, step]);

  const [mastered, setMastered] = useState<Set<string>>(new Set());

  const [activeGroup, setActiveGroup] = useState<number | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [groupComplete, setGroupComplete] = useState(false);
  const [wrongPicks, setWrongPicks] = useState<Option[]>([]);
  const [correctPick, setCorrectPick] = useState<Option | null>(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    setMastered(new Set());
    setActiveGroup(null);
    setGroupComplete(false);
    setQuestions([]);
  }, [book?.id]);

  const answerRef = useRef<(opt: Option) => void>(() => {});
  const kbRef = useRef({ activeGroup, groupComplete, questions, hotkeys, locked, correctPick });
  kbRef.current = { activeGroup, groupComplete, questions, hotkeys, locked, correctPick };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const st = kbRef.current;
      if (st.activeGroup === null || st.groupComplete) return;
      const q = st.questions[0];
      if (!q) return;
      const idx = st.hotkeys.indexOf(e.key.toLowerCase());
      if (idx < 0 || idx >= q.options.length) return;
      answerRef.current(q.options[idx]);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Hooks must precede all early returns — mismatched hook counts cause white screen
  const autoSpeak = settings?.autoSpeak ?? true;
  const speechRate = settings?.speechRate ?? 1;
  const currentWord = questions[0]?.entry?.word;
  const currentType = questions[0]?.type;
  useEffect(() => {
    // en-cn only: cn-en auto-speak would reveal the answer
    if (autoSpeak && currentType === "en-cn" && currentWord) speak(currentWord, { rate: speechRate });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWord, currentType]);

  if (!book) {
    return (
      <div className="page">
        <header className="page-head">
          <div className="page-title">{t("challenge.title")}</div>
        </header>
        {challengeBooks.length === 0 ? (
          <div className="empty">
            <IconBooks size={36} />
            <p>{t("challenge.selectBookFirst")}</p>
            <button className="btn btn-primary" onClick={() => navigate("/wordbooks")}>{t("nav.wordbooks")}</button>
          </div>
        ) : (
          <div className="card">
            <div className="card-title">{t("challenge.pickBook")}</div>
            <div className="wb-list">
              {challengeBooks.map((wb) => (
                <div className="wb-item" key={wb.id}>
                  <button className="wb-main" onClick={() => navigate("/challenge/" + wb.id)}>
                    <div className="wb-name">{wb.name}{wb.builtin && <span className="tag">{t("wordbooks.builtin")}</span>}</div>
                    <div className="muted small">{wb.entries.length} 词</div>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const backToSelect = () => {
    setActiveGroup(null);
    setGroupComplete(false);
    setWrongPicks([]);
    setCorrectPick(null);
    setLocked(false);
  };

  const startGroup = (i: number) => {
    const grp = fullGroups[i].filter((w) => !mastered.has(w.word));
    setQuestions(buildQuestions(grp, book.entries));
    setActiveGroup(i);
    setGroupComplete(false);
    setWrongPicks([]);
    setCorrectPick(null);
    setLocked(false);
  };

  if (activeGroup === null) {
    const setSize = (n: number) => {
      const v = Math.max(1, Math.min(200, Math.floor(n || 1)));
      updateSettings({ challengeGroupSize: v });
    };
    return (
      <div className="page">
        <header className="page-head">
          <div>
            <div className="page-title">{t("challenge.title")}</div>
            <div className="muted small">{book.name}</div>
          </div>
          <button className="btn btn-ghost" onClick={() => navigate("/")}>{t("challenge.back")}</button>
        </header>
        <div className="card">
          <div className="card-title row between">
            <span>{t("challenge.groups")}（{fullGroups.length}）</span>
            <div className="row gap">
              <span className="muted small">{t("challenge.groupSize")}</span>
              <div className="stepper">
                <button onClick={() => setSize((settings?.challengeGroupSize ?? 40) - 5)}>−</button>
                <input
                  type="number"
                  value={settings?.challengeGroupSize ?? 40}
                  min={1}
                  max={200}
                  onChange={(e) => setSize(Number(e.target.value))}
                />
                <button onClick={() => setSize((settings?.challengeGroupSize ?? 40) + 5)}>+</button>
              </div>
            </div>
          </div>
          <div className="group-grid">
            {fullGroups.map((g, i) => {
              const done = g.every((w) => mastered.has(w.word));
              return (
                <button key={i} className={"group-card" + (done ? " done" : "")} disabled={done} onClick={() => !done && startGroup(i)}>
                  <div className="group-idx">{i + 1}</div>
                  <div className="muted small">{done ? t("challenge.completed") : t("challenge.startGroup")}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (groupComplete) {
    return (
      <div className="page">
        <div className="card hero center">
          <div className="big-check"><IconCheck size={48} /></div>
          <div className="page-title">{t("challenge.groupDone")}</div>
          <div className="muted">{t("challenge.allCorrect")}</div>
          <div className="row gap">
            <button className="btn btn-ghost" onClick={backToSelect}>{t("challenge.backHome")}</button>
            {activeGroup + 1 < fullGroups.length && (
              <button className="btn btn-primary" onClick={() => startGroup(activeGroup + 1)}>{t("challenge.nextGroup")}</button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const current = questions[0];
  const groupTotal = fullGroups[activeGroup].length;

  const answer = (opt: Option) => {
    if (locked || correctPick) return;
    if (opt.correct) {
      setCorrectPick(opt);
      setLocked(true);
      playCorrect();
      setMastered((prev) => {
        const next = new Set(prev);
        next.add(current.entry.word);
        return next;
      });
      window.setTimeout(() => {
        setLocked(false);
        setWrongPicks([]);
        setCorrectPick(null);
        const next = questions.slice(1);
        if (next.length === 0) {
          setGroupComplete(true);
        } else {
          setQuestions(next);
        }
      }, 700);
    } else {
      playWrong();
      setWrongPicks((prev) => (prev.includes(opt) ? prev : [...prev, opt]));
    }
  };

  answerRef.current = answer;

  return (
      <div className="page challenge-page">
        <header className="study-head">
        <button className="icon-btn" onClick={backToSelect} title={t("challenge.back")}>
          <IconBooks />
        </button>
        <button className="icon-btn" onClick={() => navigate("/challenge")} title="换词库">⇄</button>
        <div className="study-progress">
          <div className="muted small">
            {t("challenge.group", { i: activeGroup + 1, n: fullGroups.length })} · {t("challenge.remaining", { n: questions.length })}
          </div>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: ((groupTotal - questions.length) / groupTotal) * 100 + "%" }}
            />
          </div>
        </div>
      </header>

      <div className="challenge-layout">
        <div className="challenge-q">
          <div className="fc-top">
            {current.type === "cn-en" ? t("challenge.typeCnToEn") : t("challenge.typeEnToCn")}
          </div>
          <div className="challenge-prompt">{current.prompt}</div>
          {current.type === "en-cn" && (
            <>
              <Phonetic us={current.entry.phonetic} uk={current.entry.phoneticUk} />
              <button className="speak-btn" title={t("study.speak")} onClick={() => speak(current.prompt, { rate: speechRate })}>🔊</button>
            </>
          )}
        </div>
        <div className="challenge-opts">
          {current.options.map((opt, i) => (
            <button
              key={i}
              className={"mc-option" + (opt === correctPick ? " correct" : "") + (wrongPicks.includes(opt) ? " wrong" : "")}
              disabled={locked}
              onClick={() => answer(opt)}
            >
              <span className="mc-opt-text">{opt.value}</span>
              {hotkeys[i] && <span className="mc-key">{hotkeys[i].toUpperCase()}</span>}
              {current.type === "cn-en" && (
                <span
                  className="mc-speak"
                  role="button"
                  title={t("study.speak")}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    speak(opt.value, { rate: speechRate });
                  }}
                >🔊</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
