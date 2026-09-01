import { useRef, useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import type { WordEntry, Wordbook } from "../lib/types";
import { speak } from "../lib/sound_speak";
import { StudyShell } from "./StudyShell";
import { t } from "../lib/i18n";

interface Props {
  entry: WordEntry;
  speechRate: number;
  input: string;
  locked: boolean;
  feedback: { correct: boolean; text: string } | null;
  listenedOnce: boolean;
  lastLabel: string;
  onInput: (v: string) => void;
  onSubmit: () => void;
  onListen: () => void;
  shellTotal: number;
  shellDone: number;
  shellPos: number;
  currentBook: Wordbook | null;
  books: Wordbook[];
  onSwitchBook: (id: string) => void;
  canGoPrev: boolean;
  canGoNext: boolean;
  onGoPrev: () => void;
  onGoNext: () => void;
  prevEntry?: WordEntry | null;
  nextEntry?: WordEntry | null;
  onSettled?: () => void;
  prevDone?: boolean;
  nextDone?: boolean;
  keyboard?: React.ReactNode;
}

export function SpellingPhase({
  entry: e, speechRate, input, locked, feedback, listenedOnce, lastLabel,
  onInput, onSubmit, onListen,
  shellTotal, shellDone, shellPos, currentBook, books, onSwitchBook,
  canGoPrev, canGoNext, onGoPrev, onGoNext,
  prevEntry, nextEntry, onSettled, prevDone, nextDone,
  keyboard,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!locked) inputRef.current?.focus();
  }, [locked]);

  return (
    <StudyShell
      label={t("study.reviewTitle")}
      currentBook={currentBook}
      books={books}
      onSwitchBook={onSwitchBook}
      done={shellDone}
      total={shellTotal}
      pos={shellPos}
      canGoPrev={canGoPrev}
      canGoNext={canGoNext}
      onGoPrev={onGoPrev}
      onGoNext={onGoNext}
      prevEntry={prevEntry}
      nextEntry={nextEntry}
      onSettled={onSettled}
      speechRate={speechRate}
      prevDone={prevDone}
      nextDone={nextDone}
      cardKind="spelling"
      keyboard={keyboard}
    >
      <div className="flashcard">
        <div className="fc-top row between">
          <span>{t("study.isReview")}</span>
          <button className="speak-btn" title={t("study.speak")} onClick={onListen}>🔊</button>
        </div>
        <div className="fc-meaning">{e.meaning}</div>
        {e.phonetic && <div className="fc-phon">{e.phonetic}</div>}
        <div className="spell-box">
          <input
            className="spell-input"
            ref={inputRef}
            autoFocus
            value={input}
            placeholder={t("study.spellPlaceholder")}
            disabled={locked}
            readOnly={Capacitor.getPlatform() === "android"}
            onChange={(ev) => onInput(ev.target.value)}
            onKeyDown={(ev) => { if (ev.key === "Enter") onSubmit(); }}
          />
          <button className="btn btn-primary" disabled={locked || !input.trim()} onClick={onSubmit}>
            {t("study.spellSubmit")}
          </button>
        </div>
        {feedback && (
          <div className={"spell-feedback " + (feedback.correct ? "ok" : "bad")}>{feedback.text}</div>
        )}
      </div>
      {listenedOnce && <div className="spell-listen-hint">{t("study.spellListenedHint")}</div>}
      {lastLabel && <div className="muted center small">{t("study.nextInterval", { label: lastLabel })}</div>}
    </StudyShell>
  );
}
