import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import type { WordEntry } from "../lib/types";
import { speak } from "../lib/sound_speak";
import { t } from "../lib/i18n";
import { Phonetic } from "./Phonetic";
import { Math } from "./Math";
import { RichText } from "./RichText";

interface Props {
  entry: WordEntry;
  mode: "normal" | "type";
  onDone: () => void;
  autoSpeak: boolean;
  rate: number;
  hideSpeak?: boolean;
  done?: boolean;
}

export interface WordDrillHandle {
  injectKey: (k: string) => void;
  injectBackspace: () => void;
}

export const WordDrill = forwardRef<WordDrillHandle, Props>(function WordDrill(
  { entry, mode, onDone, autoSpeak, rate, hideSpeak, done },
  ref,
) {
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const typeRef = useRef<TypeDrillHandle | null>(null);

  // 进入每个词（组件随 key 重挂）时自动朗读英文词
  useEffect(() => {
    if (autoSpeak && !hideSpeak) speak(entry.word, { rate: rateRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.word, autoSpeak, hideSpeak]);

  useImperativeHandle(ref, () => ({
    injectKey: (k) => typeRef.current?.injectKey(k),
    injectBackspace: () => typeRef.current?.injectBackspace(),
  }));

  if (mode === "normal")
    return <NormalDrill entry={entry} onDone={onDone} rate={rate} hideSpeak={hideSpeak} done={done} />;
  return <TypeDrill ref={typeRef} entry={entry} onDone={onDone} rate={rate} hideSpeak={hideSpeak} done={done} />;
});

/** 通用：Enter 键 = 触发 onDone（下一个词）。忽略组合键与输入框聚焦。 */
function useEnterToDone(onDone: () => void) {
  const ref = useRef(onDone);
  ref.current = onDone;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      e.preventDefault();
      ref.current();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
}

/** 「记住了」标记：点击/Enter 后按钮短暂变对勾，再触发 onDone 前进。done 时禁用。 */
function useMarkDone(onDone: () => void, done?: boolean) {
  const [marked, setMarked] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const mark = () => {
    if (done || marked) return;
    setMarked(true);
    window.setTimeout(() => onDoneRef.current(), 320);
  };
  return { marked, mark };
}

function NormalDrill({ entry, onDone, rate, hideSpeak, done }: { entry: WordEntry; onDone: () => void; rate: number; hideSpeak?: boolean; done?: boolean }) {
  const { marked, mark } = useMarkDone(onDone, done);
  useEnterToDone(mark);
  const showCheck = done || marked;
  return (
    <div className="drill normal">
      <div className="drill-word-row">
        <div className="drill-word">{entry.word}</div>
        {!hideSpeak && <button className="speak-btn" title={t("study.speak")} onClick={() => speak(entry.word, { rate })}>🔊</button>}
      </div>
      <Phonetic us={entry.phonetic} uk={entry.phoneticUk} />
      <RichText text={entry.meaning} className="drill-meaning" />
      {entry.formula && (
        <div className="drill-formula">
          <Math tex={entry.formula} block />
        </div>
      )}
      {entry.detail && <div className="drill-detail">{entry.detail}</div>}
      {entry.example && <div className="drill-example">"{entry.example}"</div>}
      {entry.exampleCn && <div className="drill-example-cn">{entry.exampleCn}</div>}
      <button className="btn btn-primary" onClick={mark} disabled={showCheck}>
        {showCheck ? "✓" : t("study.remembered")}
      </button>
      <div className="drill-hint">{t("study.rememberHint")}</div>
    </div>
  );
}

interface TypeDrillHandle {
  injectKey: (k: string) => void;
  injectBackspace: () => void;
}

const TypeDrill = forwardRef<TypeDrillHandle, { entry: WordEntry; onDone: () => void; rate: number; hideSpeak?: boolean; done?: boolean }>(
  function TypeDrill({ entry, onDone, rate, hideSpeak, done }, ref) {
    const target = entry.word;
    const chars = target.split("");
    const [input, setInput] = useState("");
    const [shake, setShake] = useState(false);
    const onDoneRef = useRef(onDone);
    onDoneRef.current = onDone;

    const { marked, mark } = useMarkDone(onDone, done);
    useEnterToDone(mark);
    const showCheck = done || marked;

    // 全局监听键盘（不使用输入框，直接捕获按键）
    useEffect(() => {
      const handler = (e: KeyboardEvent) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "Enter") {
          // Enter 交给 useEnterToDone 处理（下一个词），这里只拦截避免其它副作用
          return;
        }
        if (e.key === "Backspace") {
          e.preventDefault();
          setInput((v) => v.slice(0, -1));
          return;
        }
        if (e.key.length === 1) {
          e.preventDefault();
          setInput((v) => (v + e.key).slice(0, target.length));
        }
      };
      window.addEventListener("keydown", handler);
      return () => window.removeEventListener("keydown", handler);
    }, [target]);

    useImperativeHandle(ref, () => ({
      injectKey: (k: string) => {
        if (done || marked) return;
        setInput((v) => (v + k).slice(0, target.length));
      },
      injectBackspace: () => {
        if (done || marked) return;
        setInput((v) => v.slice(0, -1));
      },
    }));

    // 填满后判定：无错 → 清空循环；有错 → 抖动不清除
    useEffect(() => {
      if (input.length < target.length) return;
      const allCorrect = chars.every((c, i) => (input[i] ?? "").toLowerCase() === c.toLowerCase());
      if (allCorrect) {
        const tm = window.setTimeout(() => setInput(""), 350);
        return () => window.clearTimeout(tm);
      }
      setShake(true);
      const tm = window.setTimeout(() => setShake(false), 450);
      return () => window.clearTimeout(tm);
    }, [input, chars, target.length]);

    return (
      <div className={"drill type" + (shake ? " shake" : "")}>
        <div className="drill-meaning-row">
          <RichText text={entry.meaning} className="drill-meaning" />
          {!hideSpeak && <button className="speak-btn" title={t("study.speak")} onClick={() => speak(entry.word, { rate })}>🔊</button>}
        </div>
        {/* 打字版 ghost 已把目标词整词显示，音标不会额外泄题；这里照常显示美+英音标，便于练发音 */}
        <Phonetic us={entry.phonetic} uk={entry.phoneticUk} />
        {entry.formula && (
          <div className="drill-formula">
            <Math tex={entry.formula} block />
          </div>
        )}
        {entry.detail && <div className="drill-detail">{entry.detail}</div>}
        <div className="type-ghost" aria-hidden>
          {chars.map((c, i) => {
            const typed = input[i];
            let cls = "tg-char ghost";
            if (typed !== undefined) {
              cls = typed.toLowerCase() === c.toLowerCase() ? "tg-char ok" : "tg-char wrong";
            }
            return (
              <span key={i} className={cls}>
                {c}
              </span>
            );
          })}
        </div>
        <button className="btn btn-primary" onClick={mark} disabled={showCheck}>
          {showCheck ? "✓" : t("study.remembered")}
        </button>
        <div className="drill-hint">{t("study.rememberHint")}</div>
      </div>
    );
  },
);
