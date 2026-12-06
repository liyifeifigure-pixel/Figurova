/**
 * theme-reveal —— 主题圆形扩散切换引擎
 *
 * 零依赖（不依赖 React / 状态库 / 图标库 / CSS 框架），只用 DOM + Web Animations API。
 *
 * 原理：document.startViewTransition() 会把 DOM 变更前后各截一张根快照叠在一起。
 * 这里关掉它默认的交叉淡入（见 theme-reveal.css），只让「变更后」那张快照用
 * clip-path: circle() 从 0 长到铺满视口，旧快照原地不动留在底下 ——
 * 视觉上就是新主题从指定位置「长」出来，把旧主题一圈圈盖掉。
 */

export interface RevealOrigin {
  x: number;
  y: number;
}

export interface ThemeRevealOptions {
  /**
   * 应用主题变更的函数。必须【同步】改完 DOM（例如给 <html> 切 class），
   * 否则快照抓到的还是旧主题。React 用户请用 useThemeReveal，它会自动包 flushSync。
   */
  applyChange: () => void;
  /** 扩散圆心，一般是鼠标点击位置 */
  origin: RevealOrigin;
  /** 动画时长（ms）。传函数可按半径自适应，默认 320~700ms 之间随半径缩放 */
  duration?: number | ((radius: number) => number);
  /** 缓动函数，默认 cubic-bezier(0.4, 0, 0.2, 1) */
  easing?: string;
  /** 跳过动画直接切换 */
  instant?: boolean;
}

export interface PointerLikeEvent {
  clientX: number;
  clientY: number;
  /** 键盘触发的 click 事件 detail 为 0 */
  detail: number;
  currentTarget: EventTarget & Element;
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition: () => void;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

type PseudoElementAnimationOptions = KeyframeAnimationOptions & {
  pseudoElement?: string;
};

const DEFAULT_EASING = "cubic-bezier(0.4, 0, 0.2, 1)";

/** 正在播放的扩散动画，用于快速连点时取消上一段，避免两层 clip 叠加打架。 */
let runningAnimation: Animation | null = null;

/**
 * 半径越大走得越久，视觉速度才一致：小半径不至于慢得发闷，大半径不至于一闪而过。
 */
export function defaultRevealDuration(radius: number): number {
  return Math.round(Math.min(700, Math.max(320, radius * 0.55)));
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** 从原点覆盖整个视口所需半径：到四个角里最远的那个。 */
export function coverRadius(origin: RevealOrigin): number {
  const dx = Math.max(origin.x, window.innerWidth - origin.x);
  const dy = Math.max(origin.y, window.innerHeight - origin.y);
  return Math.hypot(dx, dy);
}

export function supportsThemeReveal(): boolean {
  return typeof (document as DocumentWithViewTransition).startViewTransition === "function";
}

/** 取消正在播放的扩散动画。 */
export function cancelThemeReveal(): void {
  runningAnimation?.cancel();
  runningAnimation = null;
}

/**
 * 以 origin 为圆心，让新主题圆形扩散覆盖旧主题。
 *
 * 环境不支持 View Transitions、或用户开启了「减少动效」、或传了 instant 时，
 * 直接执行 applyChange，不播动画也不报错。
 */
export function runThemeReveal(options: ThemeRevealOptions): void {
  const {
    applyChange,
    origin,
    duration = defaultRevealDuration,
    easing = DEFAULT_EASING,
    instant = false,
  } = options;

  const doc = document as DocumentWithViewTransition;

  if (instant || !doc.startViewTransition || prefersReducedMotion()) {
    applyChange();
    return;
  }

  const radius = coverRadius(origin);
  const ms = typeof duration === "function" ? duration(radius) : duration;

  cancelThemeReveal();

  const transition = doc.startViewTransition(() => {
    applyChange();
  });

  transition.ready
    .then(() => {
      const animation = document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${origin.x}px ${origin.y}px)`,
            `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
          ],
        },
        {
          duration: ms,
          easing,
          pseudoElement: "::view-transition-new(root)",
        } as PseudoElementAnimationOptions,
      );

      runningAnimation = animation;
      animation.finished
        .catch(() => {
          // 被下一次点击取消属正常情况
        })
        .finally(() => {
          if (runningAnimation === animation) runningAnimation = null;
        });
    })
    .catch(() => {
      // 过渡被打断时 ready 会 reject，忽略即可
    });
}

/**
 * 从点击事件里取扩散原点。
 * 键盘触发（Enter/Space）时 clientX/clientY 为 0 且 detail 为 0，
 * 此时退回元素中心，避免从左上角扩散的怪样子。
 */
export function revealOriginFromEvent(event: PointerLikeEvent): RevealOrigin {
  if (event.detail === 0) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  return { x: event.clientX, y: event.clientY };
}