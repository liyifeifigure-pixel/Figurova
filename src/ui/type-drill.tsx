import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const BASE_FONT_SIZE = 34;
const MIN_FONT_SIZE = 14;
/** 敲对后停留一拍再清空，让用户看到整词变绿 */
const PASS_HOLD_MS = 350;
const SHAKE_MS = 400;

/** normal：目标词以幽灵字显示；dictation：只显示自己敲过的字，未敲的位置留白 */
export type TypeDrillMode = "normal" | "dictation";

export interface TypeDrillProps {
  /** 目标词形；大小写不敏感，空格、连字符、撇号都算一个字符 */
  word: string;
  /** 已输入的字符，由调用方持有，便于和屏幕键盘共用同一份状态 */
  typed: string;
  onTypedChange: (next: string) => void;
  /** 每完整敲对一遍触发一次，参数是这个词累计的遍数 */
  onPass?: (passes: number) => void;
  /** 默写版只显示自己敲的字；普通版显示压暗的目标词 */
  mode?: TypeDrillMode;
  /** 基准字号，放进单词卡时按卡片的词形槽位传 26 */
  fontSize?: number;
  /** 监听物理键盘，默认开；嵌在别的输入场景里时关掉 */
  captureKeys?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * 打字循环：把目标词拆成逐字幽灵位，用户敲一个亮一个。
 *
 * 只管「敲字 → 着色 → 敲满判定 → 清空重来」，不渲染卡片外壳、不读写进度。
 * 屏幕键盘通过 typed / onTypedChange 接进来，物理键盘由 captureKeys 接管，
 * 两条输入路径共用同一份 typed，不会各记一套。
 */
export function TypeDrill({
  word,
  typed,
  onTypedChange,
  onPass,
  mode = "normal",
  fontSize = BASE_FONT_SIZE,
  captureKeys = true,
  disabled,
  className,
}: TypeDrillProps) {
  const [shake, setShake] = useState(false);

  const typedRef = useRef(typed);
  typedRef.current = typed;
  const changeRef = useRef(onTypedChange);
  changeRef.current = onTypedChange;
  const passRef = useRef(onPass);
  passRef.current = onPass;
  const passesRef = useRef(0);

  const boxRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  // 换词：遍数归零，输入清空
  useEffect(() => {
    passesRef.current = 0;
    setShake(false);
    if (typedRef.current) changeRef.current("");
  }, [word]);

  // 敲满判定：对 → 停一拍清空继续循环；错 → 抖动并保留输入，让用户退格改
  useEffect(() => {
    if (disabled || !word) return;
    if (typed.length < word.length) return;
    if (typed.length > word.length) {
      changeRef.current(typed.slice(0, word.length));
      return;
    }

    const ok = [...word].every((c, i) => typed[i].toLowerCase() === c.toLowerCase());
    if (ok) {
      const tm = window.setTimeout(() => {
        const next = passesRef.current + 1;
        passesRef.current = next;
        passRef.current?.(next);
        changeRef.current("");
      }, PASS_HOLD_MS);
      return () => window.clearTimeout(tm);
    }

    setShake(true);
    const tm = window.setTimeout(() => setShake(false), SHAKE_MS);
    return () => window.clearTimeout(tm);
  }, [typed, word, disabled]);

  useEffect(() => {
    if (!captureKeys || disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.repeat) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;

      if (e.key === "Backspace") {
        e.preventDefault();
        if (typedRef.current) changeRef.current(typedRef.current.slice(0, -1));
        return;
      }
      if (e.key === "Enter" || e.key.length !== 1) return;
      // preventDefault 顺带挡掉空格对屏幕键盘按钮的激活，避免一次输入两个字符
      e.preventDefault();
      if (typedRef.current.length >= word.length) return;
      changeRef.current(typedRef.current + e.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [captureKeys, disabled, word.length]);

  // 长词自动缩字号，保证整词单行不折
  useEffect(() => {
    const box = boxRef.current;
    const row = rowRef.current;
    if (!box || !row) return;

    const fit = () => {
      box.style.fontSize = fontSize + "px";
      const avail = box.clientWidth;
      const width = row.scrollWidth;
      if (avail > 0 && width > avail) {
        const size = Math.max(MIN_FONT_SIZE, Math.floor((fontSize * avail) / width));
        box.style.fontSize = size + "px";
      }
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [word, fontSize]);

  return (
    <div ref={boxRef} className={cn("w-full overflow-hidden", className)}>
      <div
        ref={rowRef}
        data-word={mode === "dictation" ? undefined : ""}
        aria-label={mode === "dictation" ? "默写输入" : `目标词 ${word}`}
        className={cn(
          "flex w-max min-w-full justify-center gap-[2px] whitespace-nowrap px-2 text-center leading-[1.5] tracking-[0.04em] [font-weight:var(--font-weight-latin)]",
          shake && "fig-shake",
        )}
      >
        {[...word].map((c, i) => {
          const t = typed[i];
          // 敲过的格子显示自己打的字：敲错时不该把正确字母摆出来
          const shown = t === undefined ? c : t;
          return (
            <span
              key={`${i}-${c}`}
              className={cn(
                "transition-colors duration-150",
                t === undefined
                  ? mode === "dictation"
                    ? "invisible"
                    : "text-muted opacity-40"
                  : t.toLowerCase() === c.toLowerCase()
                    ? "text-success"
                    : "text-wrong",
              )}
            >
              {shown === " " ? "\u00A0" : shown}
            </span>
          );
        })}
      </div>
    </div>
  );
}
