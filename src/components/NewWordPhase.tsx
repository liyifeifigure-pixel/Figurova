import { forwardRef } from "react";
import type { WordEntry } from "../lib/types";
import { WordDrill, type WordDrillHandle } from "./WordDrill";
import { StudyShell } from "./StudyShell";
import { t } from "../lib/i18n";

interface Props {
  wordKey: string;
  entry: WordEntry;
  mode: "normal" | "type";
  autoSpeak: boolean;
  speechRate: number;
  onDone: () => void;
  done: boolean;
  shellTotal: number;
  shellDone: number;
  shellPos: number;
  currentBook: any;
  books: any[];
  onSwitchBook: any;
  newWordMode: "normal" | "type";
  onSetMode: (m: "normal" | "type") => void;
  modeHotkey: string;
  remainingNew: number;
  remainingReview: number;
  isFormulaBook: boolean;
  lastLabel: string;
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

export const NewWordPhase = forwardRef<WordDrillHandle, Props>(function NewWordPhase(
  {
    wordKey, entry, mode, autoSpeak, speechRate, onDone, done,
    shellTotal, shellDone, shellPos, currentBook, books, onSwitchBook,
    newWordMode, onSetMode, modeHotkey,
    remainingNew, remainingReview, lastLabel, isFormulaBook,
    canGoPrev, canGoNext, onGoPrev, onGoNext,
    prevEntry, nextEntry, onSettled, prevDone, nextDone,
    keyboard,
  },
  ref,
) {
  return (
    <StudyShell
      label={t("study.newTitle")}
      currentBook={currentBook}
      books={books}
      onSwitchBook={onSwitchBook}
      done={shellDone}
      total={shellTotal}
      pos={shellPos}
      newWordMode={newWordMode}
      onSetMode={onSetMode}
      modeHotkey={modeHotkey}
      remainingNew={remainingNew}
      remainingReview={remainingReview}
      canGoPrev={canGoPrev}
      canGoNext={canGoNext}
      onGoPrev={onGoPrev}
      onGoNext={onGoNext}
      prevEntry={prevEntry}
      nextEntry={nextEntry}
      onSettled={onSettled}
      speechRate={speechRate}
      isFormulaBook={isFormulaBook}
      prevDone={prevDone}
      nextDone={nextDone}
      drillMode={mode}
      keyboard={keyboard}
    >
      <div className="flashcard">
        <WordDrill
          ref={ref}
          key={wordKey}
          entry={entry}
          mode={mode}
          autoSpeak={autoSpeak}
          rate={speechRate}
          hideSpeak={isFormulaBook}
          onDone={onDone}
          done={done}
        />
      </div>
      {lastLabel && <div className="muted center small">{t("study.nextInterval", { label: lastLabel })}</div>}
    </StudyShell>
  );
});
