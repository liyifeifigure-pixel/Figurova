import type { WordEntry, Wordbook } from "../lib/types";
import type { Grade } from "../lib/srs/types";
import { GRADES } from "../config";
import { Phonetic } from "./Phonetic";
import { Math } from "./Math";
import { RichText } from "./RichText";
import { speak } from "../lib/sound_speak";
import { StudyShell } from "./StudyShell";
import { t } from "../lib/i18n";

interface Props {
  entry: WordEntry;
  speechRate: number;
  onGrade: (g: Grade) => void;
  lastLabel: string;
  isFormulaBook: boolean;
  shellTotal: number;
  shellDone: number;
  shellPos: number;
  currentBook: Wordbook | null;
  books: Wordbook[];
  onSwitchBook: (id: string) => void;
  remainingNew: number;
  remainingReview: number;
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

export function ReviewPhase({
  entry: e, speechRate, onGrade, lastLabel,
  isFormulaBook,
  shellTotal, shellDone, shellPos, currentBook, books, onSwitchBook,
  remainingNew, remainingReview,
  canGoPrev, canGoNext, onGoPrev, onGoNext,
  prevEntry, nextEntry, onSettled, prevDone, nextDone,
  keyboard,
}: Props) {
  return (
    <StudyShell
      label={t("study.reviewTitle")}
      currentBook={currentBook}
      books={books}
      onSwitchBook={onSwitchBook}
      done={shellDone}
      total={shellTotal}
      pos={shellPos}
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
      keyboard={keyboard}
    >
      <div className="flashcard">
        <div className="fc-top row between">
          <span>{t("study.isReview")}</span>
          {!isFormulaBook && <button className="speak-btn" title={t("study.speak")}
            onClick={(ev) => { ev.stopPropagation(); speak(e.word, { rate: speechRate }); }}>🔊</button>}
        </div>
        <div className="fc-word-row">
          <div className="fc-word">{e.word}</div>
          {!isFormulaBook && <button className="speak-btn" title={t("study.speak")}
            onClick={(ev) => { ev.stopPropagation(); speak(e.word, { rate: speechRate }); }}>🔊</button>}
        </div>
        <Phonetic us={e.phonetic} uk={e.phoneticUk} />
        <div className="fc-back">
          <RichText text={e.meaning} className="fc-meaning" />
          {e.formula && (
            <div className="drill-formula">
              <Math tex={e.formula} block />
            </div>
          )}
          {e.detail && <div className="drill-detail">{e.detail}</div>}
          {e.example && <div className="fc-example">"{e.example}"</div>}
          {e.exampleCn && <div className="fc-example-cn">{e.exampleCn}</div>}
        </div>
      </div>
      <div className="grade-row">
        {GRADES.map((g) => (
          <button
            key={g.value}
            className="grade-btn"
            style={{ borderColor: g.color, color: g.color }}
            onClick={() => onGrade(g.value as Grade)}
          >
            <span className="grade-label">{g.label}</span>
            <span className="grade-hint">{g.hint}</span>
          </button>
        ))}
      </div>
      {lastLabel && <div className="muted center small">{t("study.nextInterval", { label: lastLabel })}</div>}
    </StudyShell>
  );
}
