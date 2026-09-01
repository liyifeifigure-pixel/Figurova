import { useEffect, useRef } from "react";
import logo from "../assets/logo-splash.png";

const DOTS = [
  { size: 14, color: "#FFD3E3", left: "12%", delay: ".2s" },
  { size: 10, color: "#FFB7CF", left: "22%", delay: ".4s" },
  { size: 18, color: "#FFE3A9", left: "86%", delay: ".3s" },
  { size: 12, color: "#FFC9B8", left: "74%", delay: ".55s" },
];

interface Props {
  onDone: () => void;
}

/** 开屏动画：雪糕弹入 + 双环扩散 + 奶油点飘落 + Figurova 奶油字体。
 *  内容播完后，从屏幕中心一个圆（真实应用界面）向外扩散（慢到快）取代开屏，
 *  复用与主题切换一致的「克隆 #root + clip-path 圆形扩散」手法。
 *  克隆提前到开屏播放期间完成，避免转场瞬间深拷贝 DOM 造成的卡顿。 */
export function SplashScreen({ onDone }: Props) {
  const cloneRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // 开屏播放尾声提前克隆（深拷贝 DOM 是重操作，提前做不卡转场）
    const preTimer = setTimeout(() => {
      cloneRef.current = buildClone();
    }, 1100);
    // 转场时刻：用预克隆的界面做圆形扩散
    const revealTimer = setTimeout(() => {
      reveal(cloneRef.current);
    }, 1600);
    return () => {
      clearTimeout(preTimer);
      clearTimeout(revealTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onDone]);

  /** 克隆真实应用界面（去掉开屏层），返回待扩散的遮罩 */
  function buildClone(): HTMLElement | null {
    const live = document.getElementById("root");
    if (!live) return null;
    const clone = live.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
    clone.querySelector(".splash")?.remove();

    const html = document.documentElement;
    const isDark = html.classList.contains("dark");
    clone.classList.toggle("dark", isDark);
    clone.setAttribute("theme-mode", isDark ? "dark" : "light");
    clone.style.cssText =
      `position:fixed;inset:0;z-index:100001;margin:0;overflow:hidden;` +
      `pointer-events:none;will-change:clip-path;` +
      `clip-path:circle(0px at 50% 50%);`;
    for (let i = 0; i < html.style.length; i++) {
      const k = html.style[i];
      clone.style.setProperty(k, html.style.getPropertyValue(k));
    }
    return clone;
  }

  /** 转场：从中心 circle(0) 向外扩散到全屏 */
  function reveal(clone: HTMLElement | null) {
    if (!clone) {
      onDone();
      return;
    }
    document.body.appendChild(clone);

    const maxR = Math.hypot(window.innerWidth, window.innerHeight);
    const anim = clone.animate(
      [
        { clipPath: "circle(0px at 50% 50%)" },
        { clipPath: `circle(${maxR}px at 50% 50%)` },
      ],
      { duration: 500, easing: "cubic-bezier(.55, 0, 1, .45)" },
    );

    const finish = () => {
      // 克隆体先设为透明（0ms 不够，给 50ms 过渡），再移除开屏和克隆体
      const splashEl = document.querySelector(".splash");
      if (splashEl) (splashEl as HTMLElement).style.display = "none";
      // 延迟移除克隆体，让真实界面完全接管
      requestAnimationFrame(() => {
        if (clone.parentNode) clone.parentNode.removeChild(clone);
      });
      onDone();
    };
    anim.addEventListener("finish", finish);
    anim.addEventListener("cancel", finish);
  }

  return (
    <div className="splash">
      <div className="splash-ring" />
      <div className="splash-ring splash-ring-2" />
      {DOTS.map((d, i) => (
        <div
          key={i}
          className="splash-dot"
          style={{ width: d.size, height: d.size, background: d.color, left: d.left, animationDelay: d.delay }}
        />
      ))}
      <img className="splash-logo" src={logo} alt="Figurova" />
      <div className="splash-brand">Figu<span>rova</span></div>
    </div>
  );
}
