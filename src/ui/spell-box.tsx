import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** 幽灵字符淡出的时长，与 base.css 里的 fig-char-out 对齐 */
const GHOST_MS = 150;
const BASE_FONT_SIZE = 26;
const MIN_FONT_SIZE = 12;

export type SpellTone = "idle" | "correct" | "wrong";

export interface SpellBoxProps {
  /** 已输入的字符，由调用方持有，屏幕键盘与物理键盘共用这一份 */
  value: string;
  /** 判定后的整段着色：通过变绿、拼错变红 */
  tone?: SpellTone;
  /** 判定失败时抖一下 */
  shake?: boolean;
  className?: string;
}

interface Ghost {
  ch: string;
  left: number;
  top: number;
  fontSize: string;
}

/**
 * 拼写输入框：只负责把已输入的字符摆出来，不接管按键。
 *
 * 字数变化时逐字入场；退格时补一个幽灵字符在原位淡出 —— 直接删掉节点的话，
 * 整行会立刻向左回缩半格，看起来像闪了一下。光标用行内块，跟着文字自然移动，
 * 不用绝对定位，也就不会在居中对齐下算错位置。
 */
export function SpellBox({ value, tone = "idle", shake, className }: SpellBoxProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  /** 上一次渲染时最后一格的视觉位置，退格时拿它做淡出 */
  const lastRef = useRef<Ghost | null>(null);
  const pendingRef = useRef<Ghost | null>(null);
  const prevRef = useRef(value);
  const [ghost, setGhost] = useState<Ghost | null>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const chars = rowRef.current?.querySelectorAll<HTMLElement>("[data-char]");
    const last = chars?.length ? chars[chars.length - 1] : null;
    if (!box || !last) {
      lastRef.current = null;
      return;
    }
    const r = last.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    lastRef.current = {
      ch: last.textContent ?? "",
      left: r.left - b.left,
      top: r.top - b.top,
      fontSize: getComputedStyle(last).fontSize,
    };
  });

  // 少了一个字（退格）才补幽灵；整段清空不补，否则会飘出一长串
  const prev = prevRef.current;
  if (value.length === prev.length - 1 && prev.startsWith(value) && lastRef.current) {
    pendingRef.current = lastRef.current;
  }
  prevRef.current = value;

  useEffect(() => {
    const g = pendingRef.current;
    if (!g) return;
    pendingRef.current = null;
    setGhost(g);
    const tm = window.setTimeout(() => setGhost(null), GHOST_MS);
    return () => window.clearTimeout(tm);
  }, [value]);

  // 长词自动缩字号，保证单行放得下
  useLayoutEffect(() => {
    const box = boxRef.current;
    const row = rowRef.current;
    if (!box || !row) return;

    box.style.fontSize = BASE_FONT_SIZE + "px";
    const avail = box.clientWidth;
    if (!avail) return;
    for (let i = 0; i < 4; i++) {
      const needed = row.scrollWidth;
      const current = parseFloat(getComputedStyle(box).fontSize);
      if (!needed || needed <= avail) break;
      const next = Math.max(MIN_FONT_SIZE, Math.floor((current * avail) / needed));
      if (next >= current) break;
      box.style.fontSize = next + "px";
    }
  }, [value]);

  const toneClass =
    tone === "correct" ? "text-success" : tone === "wrong" ? "text-wrong" : "text-foreground";

  return (
    <div
      ref={boxRef}
      className={cn(
        "relative flex w-full items-center justify-center overflow-hidden",
        className,
      )}
    >
      <div
        ref={rowRef}
        className={cn(
          "flex w-max max-w-full items-center justify-center whitespace-nowrap px-2 leading-[1.5em] [font-weight:var(--font-weight-latin)]",
          shake && "fig-shake",
        )}
      >
        {[...value].map((ch, i) => (
          <span key={i} data-char className={cn("fig-char-in", toneClass)}>
            {ch === " " ? "\u00A0" : ch}
          </span>
        ))}
        <span
          aria-hidden="true"
          className={cn(
            "fig-caret inline-block w-[2px] shrink-0 self-center bg-primary",
            tone !== "idle" && "opacity-0",
          )}
          style={{ height: "1.1em" }}
        />
      </div>

      {ghost && (
        <span
          aria-hidden="true"
          className="fig-char-out pointer-events-none absolute text-foreground [font-weight:var(--font-weight-latin)]"
          style={{ left: ghost.left, top: ghost.top, fontSize: ghost.fontSize }}
        >
          {ghost.ch}
        </span>
      )}
    </div>
  );
}
