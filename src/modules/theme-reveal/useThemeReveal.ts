import { useCallback, useRef } from "react";
import { flushSync } from "react-dom";
import {
  revealOriginFromEvent,
  runThemeReveal,
  type PointerLikeEvent,
  type RevealOrigin,
  type ThemeRevealOptions,
} from "./theme-reveal";

export type ThemeRevealConfig = Omit<ThemeRevealOptions, "applyChange" | "origin">;

export interface ThemeRevealApi {
  /** 手动指定圆心触发扩散 */
  reveal: (origin: RevealOrigin, applyChange: () => void) => void;
  /** 从点击事件自动取圆心触发扩散（推荐） */
  revealFromEvent: (event: PointerLikeEvent, applyChange: () => void) => void;
}

/**
 * React 封装：在 startViewTransition 的回调里用 flushSync 同步落地状态，
 * 保证快照抓到的是新主题而不是旧的。
 */
export function useThemeReveal(config: ThemeRevealConfig = {}): ThemeRevealApi {
  const configRef = useRef(config);
  configRef.current = config;

  const reveal = useCallback((origin: RevealOrigin, applyChange: () => void) => {
    runThemeReveal({
      ...configRef.current,
      origin,
      applyChange: () => flushSync(applyChange),
    });
  }, []);

  const revealFromEvent = useCallback(
    (event: PointerLikeEvent, applyChange: () => void) => {
      reveal(revealOriginFromEvent(event), applyChange);
    },
    [reveal],
  );

  return { reveal, revealFromEvent };
}