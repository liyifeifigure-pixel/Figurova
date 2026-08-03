import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { FiwordsData } from "../hooks/useFiwords";
import type { WordEntry } from "../lib/types";
import { findConfusables } from "../lib/challenge/confusable";
import { IconCheck, IconBooks } from "../components/Icons";
import { t } from "../lib/i18n";

interface Props {
  data: FiwordsData;
}

const GROUP_SIZE = 10;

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

export function ChallengePage({ data }: Props) {
  const navigate = useNavigate();
  const { bookId } = useParams();
  const { wordbooks, activeWordbook } = data;

  const book = useMemo(() => {
    if (bookId) return wordbooks.find((w) => w.id === bookId) ?? null;
    return activeWordbook;
  }, [bookId, wordbooks, activeWordbook]);

  const groups = useMemo(() => {
    if (!book) return [];
    const out: WordEntry[][] = [];
    for (let i = 0; i < book.entries.length; i += GROUP_SIZE) {
      out.push(book.entries.slice(i, i + GROUP_SIZE));
    }
    return out;
  }, [book]);

  const [activeGroup, setActiveGroup] = useState<number | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [groupComplete, setGroupComplete] = useState(false);
  const [chosen, setChosen] = useState<Option | null>(null);
  const [locked, setLocked] = useState(false);

  if (!book) {
    // 选词库
    return (
      <div className="page">
        <header className="page-head">
          <div className="page-title">{t("challenge.title")}</div>
        </header>
        {wordbooks.length === 0 ? (
          <div className="empty">
            <IconBooks size={36} />
            <p>{t("challenge.selectBookFirst")}</p>
            <button className="btn btn-primary" onClick={() => navigate("/wordbooks")}>{t("nav.wordbooks")}</button>
          </div>
        ) : (
          <div className="card">
            <div className="card-title">{t("challenge.pickBook")}</div>
            <div className="wb-list">
              {wordbooks.map((wb) => (
                <div className={"wb-item" + (wb.id === activeWordbook?.id ? " active" : "")} key={wb.id}>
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

  const startGroup = (i: number) => {
    setQuestions(buildQuestions(groups[i], book.entries));
    setActiveGroup(i);
    setGroupComplete(false);
    setChosen(null);
    setLocked(false);
  };

  if (activeGroup === null) {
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
          <div className="card-title">{t("challenge.groups")}（{groups.length}）</div>
          <div className="group-grid">
            {groups.map((g, i) => (
              <button key={i} className="group-card" onClick={() => startGroup(i)}>
                <div className="group-idx">{i + 1}</div>
                <div className="muted small">{t("challenge.startGroup")}</div>
              </button>
            ))}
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
            <button className="btn btn-ghost" onClick={() => { setActiveGroup(null); setGroupComplete(false); }}>{t("challenge.backHome")}</button>
            {activeGroup + 1 < groups.length && (
              <button className="btn btn-primary" onClick={() => startGroup(activeGroup + 1)}>{t("challenge.nextGroup")}</button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const current = questions[0];

  const answer = (opt: Option) => {
    if (locked || chosen) return;
    setChosen(opt);
    setLocked(true);
    window.setTimeout(() => {
      setLocked(false);
      setChosen(null);
      let next = questions.slice(1);
      if (!opt.correct) next = next.concat(questions[0]); // 错词沉到队尾，重挑战
      if (next.length === 0) {
        setGroupComplete(true);
      } else {
        setQuestions(next);
      }
    }, 700);
  };

  return (
    <div className="page study">
      <header className="study-head">
        <button className="icon-btn" onClick={() => { setActiveGroup(null); setGroupComplete(false); }} title={t("challenge.back")}>
          <IconBooks />
        </button>
        <div className="study-progress">
          <div className="muted small">
            {t("challenge.group", { i: activeGroup + 1, n: groups.length })} · {t("challenge.remaining", { n: questions.length })}
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: ((groups[activeGroup].length - questions.length) / groups[activeGroup].length) * 100 + "%" }} />
          </div>
        </div>
      </header>

      <div className="flashcard">
        <div className="fc-top">
          {current.type === "cn-en" ? t("challenge.typeCnToEn") : t("challenge.typeEnToCn")}
        </div>
        <div className="fc-word">{current.prompt}</div>
        <div className="mc-options">
          {current.options.map((opt, i) => (
            <button
              key={i}
              className={"mc-option" + (chosen ? (opt.correct ? " correct" : (chosen === opt ? " wrong" : "")) : "")}
              disabled={locked}
              onClick={() => answer(opt)}
            >
              {opt.value}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
