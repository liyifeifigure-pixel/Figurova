import { useCallback, useEffect, useState } from "react";
import type { ThemeMode } from "../lib/types";
import { loadSettings, saveSettings, defaultSettings, applyTheme } from "../lib/storage/settings";

export interface ThemeOrigin {
  x: number;
  y: number;
}

/** 主题钩子：读取/切换 白/黑 主题，并持久化。
 *
 *  enabled=true 且提供了点击坐标时，使用「新主题界面」圆形扩散动画（约 0.5s）：
 *   - 真实页面保持旧主题不动；
 *   - 克隆当前 #root 并套上「新主题」，作为遮罩从点击点 circle(0)→circle(全屏) 向外 clip 展开；
 *     用户看到的是「新主题的整个界面」从点击处向外铺开，而非一块纯色；
 *   - 遮罩完全覆盖后，才把真实页面切到新主题并移除克隆，全程无可见闪烁。
 *  无需第三方依赖，Electron 20 / 任意现代浏览器均可用。 */
export function useTheme(enabled = true) {
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    loadSettings().then((s) => {
      const t = s?.theme ?? defaultSettings().theme;
      setTheme(t);
      applyTheme(t);
    });
  }, []);

  const toggleTheme = useCallback(
    async (origin?: ThemeOrigin) => {
      const root = document.documentElement;
      const next: ThemeMode = theme === "dark" ? "light" : "dark";

      const persist = async () => {
        const s = (await loadSettings()) ?? defaultSettings();
        await saveSettings({ ...s, theme: next });
      };

      const canAnimate =
        enabled &&
        !!origin &&
        !!document.getElementById;
      if (!canAnimate) {
        setTheme(next);
        applyTheme(next);
        await persist();
        return;
      }

      const live = document.getElementById("root");
      if (!live) {
        setTheme(next);
        applyTheme(next);
        await persist();
        return;
      }

      const x = origin!.x;
      const y = origin!.y;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const maxR = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));

      // 克隆当前页面，并套上「新主题」作为遮罩
      const clone = live.cloneNode(true) as HTMLElement;
      clone.removeAttribute("id");
      clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
      if (next === "dark") {
        clone.classList.add("dark");
        clone.setAttribute("theme-mode", "dark");
      } else {
        clone.classList.remove("dark");
        clone.setAttribute("theme-mode", "light");
      }

      clone.style.cssText =
        `position:fixed;inset:0;z-index:9999;margin:0;overflow:hidden;` +
        `pointer-events:none;will-change:clip-path;` +
        `background:rgb(var(--color-background));color:rgb(var(--color-foreground));` +
        `clip-path:circle(0px at ${x}px ${y}px);`;

      // 尽量对齐滚动位置，避免扩散时内容错位
      try {
        const liveMain = live.querySelector(".app-main");
        const cloneMain = clone.querySelector(".app-main");
        if (liveMain && cloneMain) {
          (cloneMain as HTMLElement).scrollTop = (liveMain as HTMLElement).scrollTop;
        }
      } catch {
        /* 忽略 */
      }

      document.body.appendChild(clone);

      const anim = clone.animate(
        [
          { clipPath: `circle(0px at ${x}px ${y}px)` },
          { clipPath: `circle(${maxR}px at ${x}px ${y}px)` },
        ],
        { duration: 500, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
      );

      const finish = () => {
        // 遮罩已全覆盖整屏：此刻切换真实主题并移除克隆，无可见闪烁。
        root.style.transition = "none";
        document.body.style.transition = "none";
        setTheme(next);
        applyTheme(next);
        if (clone.parentNode) clone.parentNode.removeChild(clone);
        requestAnimationFrame(() => {
          root.style.transition = "";
          document.body.style.transition = "";
        });
        // 持久化（异步，不阻塞移除）
        persist().catch(() => {});
      };
      anim.addEventListener("finish", finish);
      anim.addEventListener("cancel", finish);
    },
    [theme, enabled],
  );

  return { theme, toggleTheme };
}
