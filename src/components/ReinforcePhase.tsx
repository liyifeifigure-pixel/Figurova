import { useRef, useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import type { WordEntry, Wordbook } from "../lib/types";
import type { Grade } from "../lib/srs/types";
import { Phonetic } from "./Phonetic";
import { RichText } from "./RichText";
import { speak } from "../lib/sound_speak";
import { StudyShell } from "./StudyShell";
import { t } from "../lib/i18n";

interface Props {
  entry: WordEntry;
  pendingGrade: Grade;
  speechRate: number;
  newWordMode: "normal" | "type";
  rfFromSpell: boolean;
  rfGhost: string;
  rfShake: boolean;
  rfInput: string;
  rfInRetest: boolean;
  rfFeedback: { ok: boolean; text: string } | null;
  rfLocked: boolean;
  lastLabel: string;
  onRfGhost: (v: string) => void;
  onRfInput: (v: string) => void;
  onRetest: () => void;
  onNext: () => void;
  onEnterRetest: () => void;
  onExitRetest: () => void;
  shellTotal: number;
  shellDone: number;
  shellPos: number;
  currentBook: Wordbook | null;
  books: Wordbook[];
  onSwitchBook: (id: string) => void;
  isFormulaBook: boolean;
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

/** 重练中的 retest 输入框（打字循环和自主记忆共用） */
function RetestInput({
  rfInput, rfLocked, rfFeedback, onInput, onSubmit,
}: {
  rfInput: string; rfLocked: boolean;
  rfFeedback: { ok: boolean; text: string } | null;
  onInput: (v: string) => void; onSubmit: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);

  return (
    <div className="spell-box">
      <input
        className="spell-input"
        ref={ref}
        value={rfInput}
        placeholder={t("study.rfPlaceholder")}
        disabled={rfLocked}
        readOnly={Capacitor.getPlatform() === "android"}
        onChange={(ev) => onInput(ev.target.value)}
        onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); onSubmit(); } }}
        autoFocus
      />
      <button className="btn btn-primary" disabled={rfLocked} onClick={onSubmit}>
        {t("study.spellSubmit")}
      </button>
      {rfFeedback && (
        <div className={"spell-feedback " + (rfFeedback.ok ? "ok" : "bad")}>{rfFeedback.text}</div>
      )}
    </div>
  );
}

export function ReinforcePhase({
  entry: e, pendingGrade, speechRate, newWordMode,
  rfFromSpell, rfGhost, rfShake, rfInput, rfInRetest,
  rfFeedback, rfLocked, lastLabel,
  onRfGhost, onRfInput, onRetest, onNext,
  onEnterRetest, onExitRetest,
  shellTotal, shellDone, shellPos, currentBook, books, onSwitchBook,
  isFormulaBook, remainingNew, remainingReview,
  canGoPrev, canGoNext, onGoPrev, onGoNext,
  prevEntry, nextEntry, onSettled, prevDone, nextDone,
  keyboard,
}: Props) {
  const showRetest = rfFromSpell;
  const chars = e.word.split("");
  const retest = rfInRetest ? (
    <RetestInput rfInput={rfInput} rfLocked={rfLocked} rfFeedback={rfFeedback}
      onInput={onRfInput} onSubmit={onRetest} />
  ) : null;

  // 动作按钮
  const actions = (
    <div className="rf-recall-actions" style={{ marginTop: 14 }}>
      {showRetest && !rfInRetest && (
        <button className="btn btn-primary" onClick={onEnterRetest}>{t("study.rfRetest")}</button>
      )}
      {rfInRetest && (
        <button className="btn btn-ghost" onClick={onExitRetest}>{t("study.rfBack")}</button>
      )}
      {!showRetest && (
        <button className="btn btn-primary" onClick={onNext}>{t("study.rfNext")}</button>
      )}
    </div>
  );

  const tail = lastLabel ? (
    <div className="muted center small">{t("study.nextInterval", { label: lastLabel })}</div>
  ) : null;

  // — 打字循环模式 —
  if (newWordMode === "type") {
    return (
      <StudyShell
        label={t("study.reviewTitle")}
        currentBook={currentBook} books={books} onSwitchBook={onSwitchBook}
        done={shellDone} total={shellTotal} pos={shellPos}
        remainingNew={remainingNew} remainingReview={remainingReview}
        canGoPrev={canGoPrev} canGoNext={canGoNext}
        onGoPrev={onGoPrev} onGoNext={onGoNext}
        prevEntry={prevEntry} nextEntry={nextEntry} onSettled={onSettled}
        speechRate={speechRate} isFormulaBook={isFormulaBook}
        prevDone={prevDone} nextDone={nextDone}
        keyboard={keyboard}
      >
        <div className={"flashcard" + (rfShake ? " shake" : "")}>
          <div className="reinforce-banner">
            <div className="strong">{t("study.reinforce")}</div>
            <div className="muted small">{t("study.reinforceDescType")}</div>
          </div>
          <div className="drill-meaning-row">
            <RichText text={e.meaning} className="drill-meaning" />
            {!isFormulaBook && <button className="speak-btn" title={t("study.speak")}
              onClick={(ev) => { ev.stopPropagation(); speak(e.word, { rate: speechRate }); }}>🔊</button>}
          </div>
          <Phonetic us={e.phonetic} uk={e.phoneticUk} />
          {!rfInRetest && (
            <div className="type-ghost" aria-hidden>
              {chars.map((c, i) => {
                const typed = rfGhost[i];
                let cls = "tg-char ghost";
                if (typed !== undefined) {
                  cls = typed.toLowerCase() === c.toLowerCase() ? "tg-char ok" : "tg-char wrong";
                }
                return <span key={i} className={cls}>{c}</span>;
              })}
            </div>
          )}
          {retest}
          {actions}
        </div>
        {tail}
      </StudyShell>
    );
  }

  // — 自主记忆模式 —
  return (
    <StudyShell
      label={t("study.reviewTitle")}
      currentBook={currentBook} books={books} onSwitchBook={onSwitchBook}
      done={shellDone} total={shellTotal} pos={shellPos}
      remainingNew={remainingNew} remainingReview={remainingReview}
      canGoPrev={canGoPrev} canGoNext={canGoNext}
      onGoPrev={onGoPrev} onGoNext={onGoNext}
      prevEntry={prevEntry} nextEntry={nextEntry} onSettled={onSettled}
      speechRate={speechRate} isFormulaBook={isFormulaBook}
      prevDone={prevDone} nextDone={nextDone}
      keyboard={keyboard}
    >
      <div className="flashcard">
        <div className="reinforce-banner">
          <div className="strong">{t("study.reinforce")}</div>
          <div className="muted small">{t("study.reinforceDescMemory")}</div>
        </div>
        {!rfInRetest && (
          <div className="drill-word-row">
            <div className="drill-word">{e.word}</div>
            {!isFormulaBook && <button className="speak-btn" title={t("study.speak")}
              onClick={(ev) => { ev.stopPropagation(); speak(e.word, { rate: speechRate }); }}>🔊</button>}
          </div>
        )}
        <Phonetic us={e.phonetic} uk={e.phoneticUk} />
        <RichText text={e.meaning} className="drill-meaning" />
        {e.formula && <div className="drill-formula"><span>{e.formula}</span></div>}
        {e.detail && <div className="drill-detail">{e.detail}</div>}
        {e.example && <div className="drill-example">"{e.example}"</div>}
        {e.exampleCn && <div className="drill-example-cn">{e.exampleCn}</div>}
        {retest}
        {actions}
      </div>
      {tail}
    </StudyShell>
  );
}
