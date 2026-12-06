import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Icon } from "@/ui/icon";
import { SpeakerButton } from "@/ui/speaker-button";
import { optionColumns, pageGutter, sectionGap, sectionGapTop } from "./layout";

/** 选项的判定态：idle 未作答，action 为答对后原地变成的操作按钮 */
export type OptionState = "idle" | "correct" | "wrong" | "dim" | "action";

/** 选项两种形态：中文释义选项带词性前缀，英文词形选项带发音键 */
interface OptionBase {
  id: string;
  state?: OptionState;
  /** 判定后原地淡出，占位保留 */
  out?: boolean;
}

export type PageTemplateOption =
  | (OptionBase & { kind: "cn"; label: string; pos?: string })
  | (OptionBase & { kind: "en"; label: string });

export interface PageTemplateProps {
  /** 上方卡片的内容 */
  card: ReactNode;
  /** 下方选项 */
  options: PageTemplateOption[];
  /** 选中某个选项时回调 */
  onPick?: (id: string) => void;
  /**
   * 选项下方的操作区（屏幕键盘等）。
   * 放在缩放容器里，跟着内容一起等比缩放，不会被 overflow-hidden 切掉。
   */
  footer?: ReactNode;
  className?: string;
}

/**
 * 选项配色。判定态用语义色表达：选对的框变绿，选错的框变红并划掉，
 * 其余的降透明度靠后 —— 绿/红是 Figurova 在单色设计系统上补的两支
 * 功能色（success / wrong），只在答题判定里用，不动 danger 那支单色 error。
 */
const OPTION_TONE: Record<OptionState, string> = {
  idle: "border-outline bg-card hover:bg-surface-container active:bg-surface-container-high",
  correct: "border-success bg-success-container text-success-foreground",
  wrong: "border-wrong bg-wrong-container text-wrong-foreground line-through",
  dim: "border-outline bg-card opacity-40",
  action: "border-primary bg-primary text-primary-foreground hover:bg-primary-hover",
};

/** 词性前缀的着色：判定态跟着主色走，只是淡一档 */
const POS_TONE: Record<OptionState, string> = {
  idle: "text-muted",
  correct: "opacity-70",
  wrong: "opacity-70",
  dim: "text-muted",
  action: "opacity-70",
};

/**
 * 页面模板：上方一张卡片，下方四个选项。
 *
 * 一屏之内必须放得下 —— 这里是答题页，滑一下就可能把选项带出屏幕，
 * 连点的手感全废。所以内容整体等比缩放来适配，而不是让外层滚：
 * 先按原始尺寸量一次自然高度，放不下就按 availH / naturalH 缩小，
 * 缩小时用 zoom 而不是 transform —— zoom 会连同宽度一起折算，
 * 内容宽度仍然铺满一屏，文字按变宽后的行宽重新折行，是真正的等比缩放。
 * 窗口拉高到放得下时自动回到 1，不留任何缩放痕迹。
 */
export function PageTemplate({
  card,
  options,
  onPick,
  footer,
  className,
}: PageTemplateProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);

  const fit = () => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;

    // 操作区也在这个盒子里，占掉的高度要先扣掉，剩下的才是卡片和选项能用的
    const availH = box.clientHeight - (footerRef.current?.offsetHeight ?? 0);
    if (availH <= 0) return;

    inner.style.setProperty("zoom", "1");
    const naturalH = inner.offsetHeight;
    if (!naturalH) {
      inner.style.removeProperty("zoom");
      return;
    }

    // 留 1px 余量：缩放后的小数高度会被浏览器向上取整，overflow-hidden 就从
    // 顶部切掉卡片边框（下面选项的底边同理）。宁可少缩一丝，也不切边。
    const k = availH - 1 >= naturalH ? 1 : Math.max(0.1, (availH - 1) / naturalH);
    if (k === 1) inner.style.removeProperty("zoom");
    else inner.style.setProperty("zoom", String(k));
  };

  // 没有依赖数组：卡片或选项每次变化都要重新量一次
  useLayoutEffect(() => {
    fit();
  });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => fit());
    observer.observe(box);

    // 字体是异步换上的：换成 Nunito 之后行高与折行都会变，量出来的自然高度就不准了。
    // 不在这之后再量一次，内容会比量的时候高，overflow-hidden 就会切掉卡片顶边。
    const fonts = document.fonts;
    const onFonts = () => fit();
    if (fonts) {
      void fonts.ready.then(onFonts);
      fonts.addEventListener("loadingdone", onFonts);
    }

    return () => {
      observer.disconnect();
      fonts?.removeEventListener("loadingdone", onFonts);
    };
  }, []);

  return (
    <div className={cn("flex h-full w-full flex-col", pageGutter, className)}>
      {/*
        卡片、选项、操作区同属一个居中列，彼此之间只用一档间距 —— 页面边距也是这一档，
        所以整屏只有一套间距。窗口富余的高度不塞进任何一道缝里，而是上下平分给卡片和选项，
        否则卡片和选项会被拉开、按钮离选项越来越远，看起来一段松一段紧。
        操作区（键盘）不进这一列，而是贴到屏幕底部：卡片和选项在上方剩余空间里居中，
        键盘落到底边，手不用悬在屏幕中间找键位。
        缩放只作用在卡片和选项上（innerRef），按钮和键盘保持原尺寸。
      */}
      <div
        ref={boxRef}
        className="mx-auto flex min-h-0 w-full max-w-content flex-1 flex-col overflow-hidden"
      >
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col items-center",
            // 有键盘的页面（打字/拼写/复习）卡片靠上，与选词页的卡片起始位置一致；
            // 没有操作区的页面仍是整体居中
            footer ? "justify-start" : "justify-center",
          )}
        >
          <div ref={innerRef} className={cn("flex w-full flex-col", sectionGap)}>
          {card}

          {options.length > 0 && (
            <div className={cn("grid shrink-0", sectionGap, optionColumns)}>
              {options.map((option) => {
                const state = option.state ?? "idle";
                const text =
                  option.kind === "cn" && option.pos
                    ? `${option.pos} ${option.label}`
                    : option.label;

                return (
                  <div
                    key={option.id}
                    data-option-id={option.id}
                    className={cn(
                      "flex items-stretch overflow-hidden rounded-md border transition-colors duration-fast",
                      OPTION_TONE[state],
                      option.out &&
                        "opacity-0 transition-[opacity,background-color,border-color,color] duration-300 ease-out motion-reduce:transition-none",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onPick?.(option.id)}
                      className={cn(
                        "flex min-w-0 flex-1 items-center justify-center px-3 py-4 text-center text-body",
                        option.kind === "en"
                          ? "[font-weight:var(--font-weight-latin)]"
                          : "[font-weight:var(--font-weight-cjk)]",
                      )}
                    >
                      {/*
                        两行高的固定槽位，保证释义长短不一时选项仍然等高；
                        槽位再套一层 flex 居中 —— line-clamp 的盒子内容是顶部对齐的，
                        不套这一层的话单行释义会贴在顶上而不是垂直居中。
                      */}
                      <span className="flex min-h-12 w-full min-w-0 items-center justify-center gap-1.5">
                        {state === "correct" ? (
                          <Icon name="check" size={18} className="shrink-0" />
                        ) : state === "wrong" ? (
                          <Icon name="close" size={18} className="shrink-0" />
                        ) : null}
                        <span className="line-clamp-2 min-w-0 leading-6" title={text}>
                          {option.kind === "cn" && option.pos && (
                            <span className={cn("mr-1", POS_TONE[state])}>{option.pos}</span>
                          )}
                          {option.label}
                        </span>
                      </span>
                    </button>

                    {option.kind === "en" && (
                      <SpeakerButton word={option.label} className="my-auto mr-3" />
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>

        {/*
          操作区不进缩放容器：按钮和键盘保持原尺寸，卡片与选项也按「扣掉这一行之后」
          的可用高度来缩放，不会因为多了个按钮就比挑战页小一档。
        */}
        {footer ? (
          <div ref={footerRef} className={cn("w-full shrink-0", sectionGapTop)}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
