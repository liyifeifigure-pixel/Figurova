import { useCallback, useRef } from "react";
import {
  cancel as cancelReveal,
  captureSnapshot,
  conceal as concealRaw,
  reveal as revealRaw,
  type FrameSnapshot,
} from "./frame-reveal";

export interface FrameRevealConfig {
  /** 壳（终点矩形）。默认按 id 取 `#app`，与项目里常见的根容器一致 */
  shell?: () => HTMLElement | null;
  duration?: number;
  easing?: string;
  tail?: number;
  line?: string;
  zIndex?: number;
  fallbackBg?: string;
}

export interface FrameRevealApi {
  /**
   * 点击时调用：按钮框 → 整壳，新页面从框里扩散。
   * navigate 里做路由跳转（setState / router.push），可以返回 Promise，
   * 组件会等壳的子节点真正变化后再开播（超时兜底）。
   */
  reveal: (source: HTMLElement, navigate?: () => void) => Promise<boolean>;
  /** 回退前调用：抓旧页面快照，供 conceal 使用。**必须在导航前** */
  capture: () => void;
  /** 导航后调用：整壳收缩回 target 按钮 */
  conceal: (target: HTMLElement) => boolean;
  /** 中止并清理（组件卸载时务必调用） */
  cancel: () => void;
}

/**
 * React 封装。
 *
 * ```tsx
 * const fr = useFrameReveal();
 *
 * const open = (e: React.MouseEvent<HTMLButtonElement>) => {
 *   fr.reveal(e.currentTarget, () => setView("detail"));
 * };
 *
 * const back = (e: React.MouseEvent<HTMLButtonElement>) => {
 *   fr.capture();                 // 先抓快照
 *   setView("home");              // 再换页
 *   requestAnimationFrame(() => fr.conceal(e.currentTarget));
 * };
 * ```
 *
 * 为什么不像 useSharedMove 那样包 flushSync：
 * frame-reveal 不要求在**同一帧**内完成「量 → 改 → 量」。它的时序是
 * 「量起点 → 触发换页 → 等壳的子节点变化 → 开播」，等待由 MutationObserver
 * 承担，React 的异步渲染反而更契合，因此不需要强制同步提交。
 */
export function useFrameReveal(config: FrameRevealConfig = {}): FrameRevealApi {
  const configRef = useRef(config);
  configRef.current = config;
  const snapRef = useRef<FrameSnapshot | null>(null);

  const shellOf = useCallback((): HTMLElement | null => {
    const get = configRef.current.shell;
    if (get) return get();
    return typeof document === "undefined" ? null : document.getElementById("app");
  }, []);

  const reveal = useCallback((source: HTMLElement, navigate?: () => void): Promise<boolean> => {
    const shell = shellOf();
    if (!shell) {
      navigate?.();
      return Promise.resolve(false);
    }
    const c = configRef.current;
    return revealRaw({
      source,
      shell,
      navigate,
      duration: c.duration,
      easing: c.easing,
      tail: c.tail,
      line: c.line,
      zIndex: c.zIndex,
      fallbackBg: c.fallbackBg,
    });
  }, [shellOf]);

  const capture = useCallback(() => {
    const shell = shellOf();
    snapRef.current = shell ? captureSnapshot(shell) : null;
  }, [shellOf]);

  const conceal = useCallback((target: HTMLElement): boolean => {
    const shell = shellOf();
    const snapshot = snapRef.current;
    snapRef.current = null;
    if (!shell || !snapshot) return false;
    const c = configRef.current;
    return concealRaw({
      target,
      shell,
      snapshot,
      duration: c.duration,
      easing: c.easing,
      tail: c.tail,
      line: c.line,
      zIndex: c.zIndex,
      fallbackBg: c.fallbackBg,
    });
  }, [shellOf]);

  const cancel = useCallback(() => {
    snapRef.current = null;
    cancelReveal();
  }, []);

  return { reveal, capture, conceal, cancel };
}
