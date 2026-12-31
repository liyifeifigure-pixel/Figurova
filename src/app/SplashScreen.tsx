import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import logo from "../assets/logo-splash.png";
import { markBootReady } from "./boot";

/** 奶油点：位置/大小/延迟与 1.0 的开屏保持一致 */
const DOTS = [
  { size: 14, color: "#FFD3E3", left: "12%", delay: ".2s" },
  { size: 10, color: "#FFB7CF", left: "22%", delay: ".4s" },
  { size: 18, color: "#FFE3A9", left: "86%", delay: ".3s" },
  { size: 12, color: "#FFC9B8", left: "74%", delay: ".55s" },
];

/** 扩散时长与安全兜底：动画都结束就退场，最长也不超过 2400ms */
const REVEAL_MS = 560;
const SPLASH_GUARD_MS = 2400;

interface Props {
  onDone: () => void;
}

/**
 * 开屏动画：雪糕回弹 + 双环扩散 + 奶油点飘落 + Figurova 奶油字，播完圆形扩散进主页。
 *
 * 三处与「闪一下 / 结尾被截断」直接相关，改的时候一起看：
 * 1. 雪糕从第一帧就是可见的（splash.css 里不做透明度入场）。系统启动画面画的是同一张图，
 *    它撤掉的那一刻网页里的雪糕必须已经在原处，否则就是「出现→消失→再弹出」。
 * 2. 交接时机等图片解码：decode() 完成后才通知原生撤启动画面，否则撤掉时图还没画出来。
 * 3. 退场由动画完成事件触发（getAnimations().finished），不再写死 1600ms；
 *    固定定时器只要有一项动画比它长，结尾就会被切掉。
 *
 * 开屏层用 Portal 挂在 body 上：它不能待在 #root 里，否则会连同主页一起被圆形裁掉。
 */
export function SplashScreen({ onDone }: Props) {
  const splashRef = useRef<HTMLDivElement | null>(null);
  const logoRef = useRef<HTMLImageElement | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const el = splashRef.current;
    let cancelled = false;

    // 图片解码完再交接：系统启动画面撤掉时，雪糕必须已经能画出来
    const img = logoRef.current;
    const decoded =
      img && typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve();
    decoded.then(() => {
      if (cancelled) return;
      requestAnimationFrame(() => markBootReady());
    });

    // 退场等动画真的播完，而不是数固定毫秒
    const animations =
      el && typeof el.getAnimations === "function" ? el.getAnimations({ subtree: true }) : [];
    const allDone = animations.length
      ? Promise.all(animations.map((a) => a.finished.catch(() => undefined)))
      : new Promise((resolve) => setTimeout(resolve, SPLASH_GUARD_MS));
    const guard = new Promise((resolve) => setTimeout(resolve, SPLASH_GUARD_MS));
    void Promise.race([allDone, guard]).then(() => {
      if (!cancelled) reveal();
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function reveal() {
    const root = document.getElementById("root");
    const splashEl = splashRef.current;
    if (!root || !splashEl) {
      onDoneRef.current();
      return;
    }

    // 让真实界面压到开屏层之上，再从一个点长大到盖满全屏
    root.style.position = "relative";
    root.style.zIndex = "2";
    root.style.willChange = "clip-path";
    splashEl.style.zIndex = "1";

    // 圆心在屏幕中心：覆盖到四角只需要对角线的一半，写整条对角线会让扩散提前一半就铺满
    const maxRadius = Math.hypot(window.innerWidth, window.innerHeight) / 2;
    const anim = root.animate(
      [
        { clipPath: "circle(0px at 50% 50%)" },
        { clipPath: `circle(${maxRadius}px at 50% 50%)` },
      ],
      { duration: REVEAL_MS, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );

    const finish = () => {
      // 先把开屏层藏掉，再恢复主页的图层顺序；
      // 反过来的话，中间那一帧会因为没有 z-index 让开屏重新压回主页上面。
      splashEl.style.display = "none";
      root.style.clipPath = "";
      root.style.zIndex = "";
      root.style.position = "";
      root.style.willChange = "";
      // 首帧用的奶油色画布（index.html 内联）到此交还给主题，避免深色下留一圈奶油
      document.documentElement.style.backgroundColor = "";
      onDoneRef.current();
    };
    anim.addEventListener("finish", finish);
    anim.addEventListener("cancel", finish);
  }

  return createPortal(
    <div className="splash" ref={splashRef}>
      <div className="splash-ring" />
      <div className="splash-ring splash-ring-2" />
      {DOTS.map((d, i) => (
        <div
          key={i}
          className="splash-dot"
          style={{ width: d.size, height: d.size, background: d.color, left: d.left, animationDelay: d.delay }}
        />
      ))}
      <img className="splash-logo" ref={logoRef} src={logo} alt="Figurova" />
      <div className="splash-brand">
        Figu<span>rova</span>
      </div>
    </div>,
    document.body,
  );
}
