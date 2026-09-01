import { useRef, useEffect, useLayoutEffect } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import type { Wordbook, WordEntry } from "../lib/types";
import { IconBack } from "./Icons";
import { WordDrill } from "./WordDrill";
import { Phonetic } from "./Phonetic";
import { RichText } from "./RichText";
import { speak } from "../lib/sound_speak";
import { t } from "../lib/i18n";

function SpellPreview({ entry, speechRate, isFormulaBook, done }: {
  entry: WordEntry; speechRate: number; isFormulaBook: boolean; done: boolean;
}) {
  return (
    <div className="drill spell">
      <div className="drill-meaning-row">
        <RichText text={entry.meaning} className="drill-meaning" />
        {!isFormulaBook && (
          <button className="speak-btn" onClick={(e) => { e.stopPropagation(); speak(entry.word, { rate: speechRate }); }}>🔊</button>
        )}
      </div>
      <Phonetic us={entry.phonetic} uk={entry.phoneticUk} />
      {entry.formula && (
        <div className="drill-formula">
          <div style={{ opacity: 0.85 }}>
            <RichText text={entry.meaning} className="drill-meaning" />
          </div>
        </div>
      )}
      <div className="spell-box">
        <input className="spell-input" placeholder={t("study.spellPlaceholder")} readOnly tabIndex={-1} />
      </div>
      <button className="btn btn-primary" disabled>
        {done ? "✓" : t("study.submit")}
      </button>
    </div>
  );
}

let lastProgressPct = 0;
let suppressClick = false;

interface Props {
  label: string;
  currentBook?: Wordbook | null;
  books?: Wordbook[];
  onSwitchBook?: (id: string) => void;
  children: React.ReactNode;
  done: number;
  total: number;
  pos?: number;
  newWordMode?: "normal" | "type";
  onSetMode?: (m: "normal" | "type") => void;
  modeHotkey?: string;
  remainingNew?: number;
  remainingReview?: number;
  canGoPrev?: boolean;
  canGoNext?: boolean;
  onGoPrev?: () => void;
  onGoNext?: () => void;
  prevEntry?: WordEntry | null;
  nextEntry?: WordEntry | null;
  onSettled?: () => void;
  drillMode?: "normal" | "type";
  speechRate?: number;
  isFormulaBook?: boolean;
  prevDone?: boolean;
  nextDone?: boolean;
  cardKind?: "word" | "spelling";
  keyboard?: React.ReactNode;
}

export function StudyShell({
  label, currentBook, books, onSwitchBook,
  children, done, total, pos,
  newWordMode, onSetMode, modeHotkey,
  remainingNew, remainingReview,
  canGoPrev, canGoNext, onGoPrev, onGoNext,
  prevEntry, nextEntry, onSettled,
  drillMode = "normal", speechRate = 1, isFormulaBook = false,
  prevDone = false, nextDone = false,
  cardKind = "word",
  keyboard,
}: Props) {
  const navigate = useNavigate();
  const pct = total ? (done / total) * 100 : 0;
  const isAndroid = Capacitor.getPlatform() === "android";

  const fillRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = fillRef.current;
    if (!el) return;
    if (lastProgressPct === pct) return;
    el.style.transition = "none";
    el.style.width = lastProgressPct + "%";
    el.getBoundingClientRect();
    el.style.transition = "width .3s ease";
    el.style.width = pct + "%";
    lastProgressPct = pct;
  }, [pct]);

  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const cardWidthRef = useRef(0);
  const dragStartRef = useRef<number | null>(null);
  const dragMovedRef = useRef(false);
  const navigatingRef = useRef(false);

  const canGoPrevRef = useRef(canGoPrev);
  canGoPrevRef.current = canGoPrev;
  const canGoNextRef = useRef(canGoNext);
  canGoNextRef.current = canGoNext;
  const onGoPrevRef = useRef(onGoPrev);
  onGoPrevRef.current = onGoPrev;
  const onGoNextRef = useRef(onGoNext);
  onGoNextRef.current = onGoNext;
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;

  useLayoutEffect(() => {
    if (viewportRef.current && trackRef.current) {
      cardWidthRef.current = viewportRef.current.offsetWidth;
      trackRef.current.style.transform = `translateX(${-cardWidthRef.current}px)`;
    }
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (viewportRef.current && trackRef.current) {
        cardWidthRef.current = viewportRef.current.offsetWidth;
        if (!navigatingRef.current && dragStartRef.current === null) {
          trackRef.current.style.transform = `translateX(${-cardWidthRef.current}px)`;
        }
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const navigateCard = (dir: "prev" | "next") => {
    if (navigatingRef.current) return;
    if (dir === "next" && !canGoNextRef.current) return;
    if (dir === "prev" && !canGoPrevRef.current) return;

    navigatingRef.current = true;
    const cw = cardWidthRef.current;
    if (trackRef.current) {
      trackRef.current.classList.add("smooth");
      const target = dir === "next" ? -cw * 2 : 0;
      trackRef.current.style.transform = `translateX(${target}px)`;
    }

    setTimeout(() => {
      if (trackRef.current) trackRef.current.classList.remove("smooth");
      flushSync(() => {
        if (dir === "next") onGoNextRef.current?.();
        else onGoPrevRef.current?.();
      });
      if (trackRef.current) {
        trackRef.current.style.transform = `translateX(${-cardWidthRef.current}px)`;
      }
      navigatingRef.current = false;
      setTimeout(() => onSettledRef.current?.(), 50);
    }, 300);
  };

  useEffect(() => {
    const isAndroid = Capacitor.getPlatform() === "android";
    let dragStartX: number | null = null;
    let dragStartY: number | null = null;
    let dragMoved = false;
    let isHorizontal = false;

    const shouldIgnore = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return true;
      if (el.isContentEditable) return true;
      if (el.closest(".vk-panel")) return true;
      return false;
    };

    const startDrag = (clientX: number, clientY: number) => {
      dragStartX = clientX;
      dragStartY = clientY;
      dragMoved = false;
      isHorizontal = false;
      if (trackRef.current) trackRef.current.classList.remove("smooth");
    };

    const moveDrag = (clientX: number): boolean => {
      if (dragStartX === null) return false;
      const dx = clientX - dragStartX;
      if (!dragMoved && Math.abs(dx) > 6) {
        dragMoved = true;
        isHorizontal = true;
      }
      if (!isHorizontal) return false;

      let actualDx = dx;
      if (!canGoPrevRef.current && dx > 0) actualDx = dx * 0.3;
      if (!canGoNextRef.current && dx < 0) actualDx = dx * 0.3;

      if (trackRef.current) {
        trackRef.current.style.transform = `translateX(${-cardWidthRef.current + actualDx}px)`;
      }
      return true;
    };

    const endDrag = () => {
      if (dragStartX === null) return;
      dragStartX = null;
      dragStartY = null;
      if (!dragMoved || !isHorizontal) return;

      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 400);

      const cw = cardWidthRef.current;
      const transformStr = trackRef.current?.style.transform || "";
      const match = transformStr.match(/translateX\(([-\d.]+)px\)/);
      const currentTransform = match ? parseFloat(match[1]) : -cw;
      const dragOffset = currentTransform + cw;
      const threshold = cw * 0.25;

      if (trackRef.current) {
        trackRef.current.classList.add("smooth");
        if (dragOffset < -threshold && canGoNextRef.current) {
          navigatingRef.current = true;
          trackRef.current.style.transform = `translateX(${-cw * 2}px)`;
          setTimeout(() => {
            if (trackRef.current) trackRef.current.classList.remove("smooth");
            flushSync(() => onGoNextRef.current?.());
            if (trackRef.current) trackRef.current.style.transform = `translateX(${-cardWidthRef.current}px)`;
            navigatingRef.current = false;
            setTimeout(() => onSettledRef.current?.(), 50);
          }, 300);
        } else if (dragOffset > threshold && canGoPrevRef.current) {
          navigatingRef.current = true;
          trackRef.current.style.transform = `translateX(0px)`;
          setTimeout(() => {
            if (trackRef.current) trackRef.current.classList.remove("smooth");
            flushSync(() => onGoPrevRef.current?.());
            if (trackRef.current) trackRef.current.style.transform = `translateX(${-cardWidthRef.current}px)`;
            navigatingRef.current = false;
            setTimeout(() => onSettledRef.current?.(), 50);
          }, 300);
        } else {
          trackRef.current.style.transform = `translateX(${-cw}px)`;
          setTimeout(() => {
            if (trackRef.current) trackRef.current.classList.remove("smooth");
          }, 300);
        }
      }
    };

    if (isAndroid) {
      const onTouchStart = (e: TouchEvent) => {
        if (e.touches.length !== 1) return;
        if (shouldIgnore(e.target)) return;
        const t = e.touches[0];
        startDrag(t.clientX, t.clientY);
      };
      const onTouchMove = (e: TouchEvent) => {
        if (dragStartX === null) return;
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        if (!dragMoved && dragStartY !== null) {
          const dx = Math.abs(t.clientX - dragStartX);
          const dy = Math.abs(t.clientY - dragStartY);
          if (dy > dx && dy > 8) { dragStartX = null; dragStartY = null; return; }
        }
        if (moveDrag(t.clientX)) e.preventDefault();
      };
      const onTouchEnd = () => endDrag();
      const onTouchCancel = () => endDrag();
      const onClickCapture = (e: MouseEvent) => {
        if (suppressClick) { e.preventDefault(); e.stopPropagation(); }
      };

      window.addEventListener("touchstart", onTouchStart, { passive: true });
      window.addEventListener("touchmove", onTouchMove, { passive: false });
      window.addEventListener("touchend", onTouchEnd);
      window.addEventListener("touchcancel", onTouchCancel);
      window.addEventListener("click", onClickCapture, true);
      return () => {
        window.removeEventListener("touchstart", onTouchStart);
        window.removeEventListener("touchmove", onTouchMove);
        window.removeEventListener("touchend", onTouchEnd);
        window.removeEventListener("touchcancel", onTouchCancel);
        window.removeEventListener("click", onClickCapture, true);
      };
    }

    const onDown = (e: PointerEvent) => {
      if (shouldIgnore(e.target)) return;
      startDrag(e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => { moveDrag(e.clientX); };
    const onUp = () => endDrag();
    const onClickCapture = (e: MouseEvent) => {
      if (suppressClick) { e.preventDefault(); e.stopPropagation(); }
    };

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("click", onClickCapture, true);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("click", onClickCapture, true);
    };
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); navigateCard("prev"); }
      else if (e.key === "ArrowRight") { e.preventDefault(); navigateCard("next"); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="page study">
      <header className="study-head">
        <button className="icon-btn" onClick={() => navigate("/")} title={t("study.backToday")}>
          <IconBack />
        </button>
        <div className="study-progress">
          <div className="muted small">
            {t("study.progress", { i: done, n: total })} {label}
          </div>
          <div className="progress-bar">
            <div className="progress-fill" ref={fillRef} style={{ width: pct + "%" }} />
          </div>
          {remainingNew !== undefined && remainingReview !== undefined && (
            <div className="study-remaining">
              剩余 {remainingNew} 新词 · {remainingReview} 复习
            </div>
          )}
        </div>
        {newWordMode && onSetMode && (
          <div className="mode-switch-mini">
            <div className="seg">
              <button className={"seg-opt" + (newWordMode === "normal" ? " active" : "")} onClick={() => onSetMode("normal")}>{t("study.modeNormal")}</button>
              <button className={"seg-opt" + (newWordMode === "type" ? " active" : "")} onClick={() => onSetMode("type")}>{t("study.modeType")}</button>
            </div>
            <div className="muted smallest">{t("study.modeToggleHint", { key: modeHotkey || "F2" })}</div>
          </div>
        )}
      </header>

      {books && books.length > 1 && (
        <div className="study-tabs">
          {books.map((wb) => (
            <button
              key={wb.id}
              className={"study-tab" + (wb.id === currentBook?.id ? " active" : "")}
              onClick={() => onSwitchBook?.(wb.id)}
            >
              {wb.name}
            </button>
          ))}
        </div>
      )}

      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
        <defs>
          <mask id="nav-mask-left" maskUnits="objectBoundingBox" maskContentUnits="objectBoundingBox">
            <path d="M0.16 0.5 L0.84 0.16 L0.84 0.84 Z" fill="white" stroke="white" strokeWidth="0.16" strokeLinejoin="round" />
          </mask>
          <mask id="nav-mask-right" maskUnits="objectBoundingBox" maskContentUnits="objectBoundingBox">
            <path d="M0.84 0.5 L0.16 0.16 L0.16 0.84 Z" fill="white" stroke="white" strokeWidth="0.16" strokeLinejoin="round" />
          </mask>
        </defs>
      </svg>

      <div className="study-body">
        {!isAndroid && canGoPrev !== undefined && (
          <button className="nav-arrow nav-prev" onClick={() => navigateCard("prev")} disabled={!canGoPrev} title={t("study.prev")} aria-label={t("study.prev")} />
        )}
        <div className="study-viewport" ref={viewportRef}>
          <div className="study-track" ref={trackRef}>
            <div className="card-slot" style={{ pointerEvents: "none" }}>
              {prevEntry && (
                <div className="flashcard" key={prevEntry.word}>
                  {cardKind === "spelling" ? (
                    <SpellPreview entry={prevEntry} speechRate={speechRate} isFormulaBook={isFormulaBook} done={prevDone} />
                  ) : (
                    <WordDrill entry={prevEntry} mode={drillMode} onDone={() => {}} autoSpeak={false} rate={speechRate} hideSpeak={isFormulaBook} done={prevDone} />
                  )}
                </div>
              )}
            </div>
            <div className="card-slot">{children}</div>
            <div className="card-slot" style={{ pointerEvents: "none" }}>
              {nextEntry && (
                <div className="flashcard" key={nextEntry.word}>
                  {cardKind === "spelling" ? (
                    <SpellPreview entry={nextEntry} speechRate={speechRate} isFormulaBook={isFormulaBook} done={nextDone} />
                  ) : (
                    <WordDrill entry={nextEntry} mode={drillMode} onDone={() => {}} autoSpeak={false} rate={speechRate} hideSpeak={isFormulaBook} done={nextDone} />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        {!isAndroid && canGoNext !== undefined && (
          <button className="nav-arrow nav-next" onClick={() => navigateCard("next")} disabled={!canGoNext} title={t("study.next")} aria-label={t("study.next")} />
        )}
      </div>
      {keyboard}
    </div>
  );
}
