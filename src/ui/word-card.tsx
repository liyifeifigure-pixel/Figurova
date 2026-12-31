import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { shortenMeaning } from "@/lib/meaning";
import { SpeakerButton } from "./speaker-button";

export type WordCardVariant = "both" | "cn" | "en";

export interface WordCardProps {
  word: string;
  phonetic?: string;
  /** 纯英版（variant="en"）不渲染释义，可不传 */
  meaning?: string;
  /** 中英 / 中 / 英 三版，版式对齐 design/word-cards.html */
  variant?: WordCardVariant;
  /**
   * 卡片下半区的自定义内容，只对 variant="en" 生效。
   * 纯英版下半区本来空着，用来放挑战页的进度与判定结果，卡片高度不变。
   */
  footer?: ReactNode;
  /**
   * 词形槽位换成自定义内容（打字组件、输入框）。槽位高度不变，
   * 卡片的 title 也不再挂目标词，避免悬停把答案漏出来。
   */
  wordSlot?: ReactNode;
  /** 隐藏音标文字，只留发音键（拼写测试用，音标等于给答案） */
  hidePhonetic?: boolean;
  /**
   * 中英卡的展开态（新词选释义答对后的过渡）。
   * 不传则按 variant 静态渲染；传 false 时只露词形并居中，音标与释义留白；
   * 传 true 时词形上移、字号收一档，音标与释义依次浮现。
   */
  reveal?: boolean;
  className?: string;
}

/** 词形自适应缩小的下限，再小就没法读了 */
const MIN_WORD_SIZE = 12;

/**
 * 单词卡。高度定死 360px —— 不随释义长短、选项条数或窗口大小变化，
 * 三版并排也不会长短不一。
 *
 * 词形槽位（34px，纯英 46px）不靠字符数猜，而是按真实渲染宽度量：
 * 放得下就保持基准字号，放不下才等比缩到刚好放下。
 * 音标槽位固定 28px，没有音标也占位，卡片高度才不会塌。
 * 释义超出按行截断，完整内容挂在 title 上，悬停可看全文。
 */
export function WordCard({
  word,
  phonetic,
  meaning,
  variant = "both",
  footer,
  wordSlot,
  hidePhonetic,
  reveal,
  className,
}: WordCardProps) {
  const wordBoxRef = useRef<HTMLHeadingElement>(null);
  const wordTextRef = useRef<HTMLSpanElement>(null);

  const animateReveal = reveal !== undefined;
  const revealed = reveal === true;
  const isCn = variant === "cn";
  const full = (meaning ?? "").replace(/\s+/g, " ").trim();
  // 中英卡按设计稿显示完整释义：词性块全留，超出按行截断，完整内容挂 title 悬停看。
  // 「中」版只留第一个词性。
  const { text, truncated } = shortenMeaning(
    full,
    variant === "both" ? { maxPos: 99 } : undefined,
  );

  // 首帧不开过渡：展开态的初始位移要在首次绘制前就位，否则会看到词形从上方滑下来
  const [motion, setMotion] = useState(false);
  useEffect(() => {
    if (!animateReveal) return;
    const id = requestAnimationFrame(() => setMotion(true));
    return () => cancelAnimationFrame(id);
  }, [animateReveal]);

  // 收起态的「词形居中」靠布局让位，不做测量位移：
  // 下半区（分隔线 + 释义槽位）收成 0 高，上半区 flex-1 自然占满卡片，
  // 词形与音标就在卡片正中。字号、整页缩放怎么变，中心都不需要重算 ——
  // 用 transform 量出来的位移会在字体/缩放变化后重算，看起来就是词形从上滑到下。
  useLayoutEffect(() => {
    const box = wordBoxRef.current;
    const span = wordTextRef.current;
    if (!box || !span) return;

    const fit = () => {
      span.style.fontSize = "";
      const available = box.clientWidth;
      if (!available) return;
      for (let i = 0; i < 4; i++) {
        const needed = span.scrollWidth;
        const current = parseFloat(getComputedStyle(span).fontSize);
        if (!needed || needed <= available) break;
        const next = Math.max(MIN_WORD_SIZE, Math.floor((current * available) / needed));
        if (next >= current) break;
        span.style.fontSize = `${next}px`;
      }
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);

    // 字体换成 Nunito 之后同一个词量出来的宽度会变，不重算一次就可能仍按旧字号显示
    const fonts = document.fonts;
    const onFonts = () => fit();
    if (fonts) void fonts.ready.then(onFonts);

    return () => observer.disconnect();
  }, [word, variant, reveal]);

  const wordSize = animateReveal
    ? revealed
      ? "text-[26px]"
      : "text-[36px]"
    : variant === "en"
      ? "text-[36px]"
      : "text-[26px]";

  // 音标与释义的浮现比词形上移晚一拍：先看到词形让位，再补全信息
  const meaningFade = cn(
    animateReveal && (revealed ? "opacity-100" : "opacity-0"),
    animateReveal &&
      motion &&
      "transition-opacity duration-300 ease-out delay-250 motion-reduce:transition-none",
  );

  return (
    <article
      className={cn(
        "word-card relative flex h-[360px] w-full flex-col overflow-hidden rounded-md border border-outline bg-surface p-5 text-center",
        className,
      )}
    >
      {isCn ? (
        <div className="flex flex-1 items-center justify-center">
          <p
            className="line-clamp-6 text-[17px] leading-[26px] text-foreground [font-weight:var(--font-weight-cjk)] [overflow-wrap:anywhere]"
            title={truncated ? full : undefined}
          >
            {text}
          </p>
        </div>
      ) : (
        <>
          {/* 词形+音标占上半区，释义占下半区：卡片被拉高时两边一起撑开，而不是挤成一条 */}
          <div
            className={cn(
              "flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-1",
              // 收起态下半区收成 0 高、释义层仍是 opacity-0 却吃点击，
              // 把这一块抬到释义层之上（flex 子项支持 z-index，且不改 offsetParent）
              animateReveal && "z-10",
            )}
          >
            <h3
              ref={wordBoxRef}
              className={cn(
                "min-w-0 overflow-hidden text-center text-foreground [font-weight:var(--font-weight-latin)]",
                // 槽位按字号取 1.5em：Nunito 的字形框约 1.36em，行高比字形框矮时
                // overflow-hidden 会连 g/y/p 的下伸部一起切掉；槽位留够余量，
                // 就不必在「切边框」和「切降部」之间二选一
                "h-[1.5em] leading-[1.5em]",
                wordSize,
                animateReveal &&
                  motion &&
                  "transition-[font-size] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              )}
              title={wordSlot ? undefined : word}
            >
              {wordSlot ?? (
                <span data-word ref={wordTextRef} className="inline-block whitespace-nowrap align-top">
                  {word}
                </span>
              )}
            </h3>

            {/* 音标与发音键在收起态就露出来：选项页的英文态就是标准英文卡 */}
            <div className="flex h-7 min-w-0 items-center justify-center gap-2">
              {!hidePhonetic && (
                <span className={cn("truncate text-[14px] text-muted", !phonetic && "opacity-45")}>
                  {phonetic || "无音标"}
                </span>
              )}
              <SpeakerButton word={word} />
            </div>
          </div>

          {variant === "both" && (
            <>
              {/* 收起态收成 0 高：上半区占满卡片，词形与音标落在正中 */}
              <div
                className={cn(
                  "shrink-0 bg-outline",
                  animateReveal && !revealed ? "my-0 h-0" : "my-3 h-px",
                  animateReveal &&
                    motion &&
                    "transition-[height,margin] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  meaningFade,
                )}
              />
              {/* 释义占固定槽位、从分隔线下方开始，不随内容长短上下浮动 */}
              <div
                className={cn(
                  "flex items-start justify-center overflow-hidden",
                  animateReveal && !revealed ? "flex-[0_0_0px]" : "flex-1",
                  animateReveal &&
                    motion &&
                    "transition-[flex-grow] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  meaningFade,
                )}
              >
                <p
                  className="line-clamp-6 text-[15px] leading-[22px] text-muted [font-weight:var(--font-weight-cjk)] [overflow-wrap:anywhere]"
                  title={truncated ? full : undefined}
                >
                  {text}
                </p>
              </div>
            </>
          )}

          {variant === "en" && footer ? (
            <>
              <div className="my-3 h-px shrink-0 bg-outline" />
              <div className="flex shrink-0 flex-col items-center justify-center gap-2">
                {footer}
              </div>
            </>
          ) : null}
        </>
      )}
    </article>
  );
}