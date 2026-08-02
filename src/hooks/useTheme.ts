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
 *   - 克隆当前 #root 并套上对应主题，作为遮罩从点击点做 clip 圆形动画：
 *       · 白→黑（next=dark）：新「黑」主题界面从点击点 circle(0)→circle(全屏) 向外铺开；
 *       · 黑→白（next=light）：旧「黑」主题界面从 circle(全屏)→circle(0) 向内缩进到点击点，
 *         底下露出「白」主题界面（用户看到的是黑色缩进去、白色吃进来）。
 *   - 遮罩动画结束后，才把真实页面切到新主题并移除克隆，全程无可见闪烁。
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
      const toDark = next === "dark";

      const persist = async () => {
        const s = (await loadSettings()) ?? defaultSettings();
        await saveSettings({ ...s, theme: next });
      };

      const canAnimate = enabled && !!origin && !!document.getElementById;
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

      // 不同方向的遮罩策略：
      //  toDark：克隆体套「新(黑)」主题，向外铺开；真实页面保持「旧(白)」。
      //  toLight：克隆体保持「旧(黑)」主题满屏覆盖；真实页面先切「新(白)」（被遮罩盖住不可见）。
      const clone = live.cloneNode(true) as HTMLElement;
      clone.removeAttribute("id");
      clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));

      const setLiveThemeInstant = (t: ThemeMode) => {
        root.style.transition = "none";
        document.body.style.transition = "none";
        applyTheme(t);
        requestAnimationFrame(() => {
          root.style.transition = "";
          document.body.style.transition = "";
        });
      };

      let fromClip: string;
      let toClip: string;

      if (toDark) {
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
        fromClip = `circle(0px at ${x}px ${y}px)`;
        toClip = `circle(${maxR}px at ${x}px ${y}px)`;
      } else {
        // 旧(黑)主题满屏覆盖，向内缩进
        // 注意：下面会把真实页面切到「白」，克隆体需强制保持暗色，
        // 否则会继承变亮后的 CSS 变量而“变白”，就不是“黑色缩进去”了。
        clone.classList.add("dark");
        clone.setAttribute("theme-mode", "dark");
        clone.style.cssText =
          `position:fixed;inset:0;z-index:9999;margin:0;overflow:hidden;` +
          `pointer-events:none;will-change:clip-path;` +
          `background:rgb(var(--color-background));color:rgb(var(--color-foreground));` +
          `clip-path:circle(${maxR}px at ${x}px ${y}px);`;
        fromClip = `circle(${maxR}px at ${x}px ${y}px)`;
        toClip = `circle(0px at ${x}px ${y}px)`;
        // 真实页面先切到「新(白)」，但被满屏遮罩盖住，用户看不到翻面
        setLiveThemeInstant("light");
      }

      // 对齐滚动位置（仅 toLight 需要，toDark 下 live 仍是旧主题，遮罩也是新主题快照）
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
        [{ clipPath: fromClip }, { clipPath: toClip }],
        { duration: 500, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
      );

      const finish = () => {
        // 遮罩动画结束：把真实页面落到新主题并移除克隆，无可见闪烁
        setLiveThemeInstant(next);
        setTheme(next);
        if (clone.parentNode) clone.parentNode.removeChild(clone);
        persist().catch(() => {});
      };
      anim.addEventListener("finish", finish);
      anim.addEventListener("cancel", finish);
    },
    [theme, enabled],
  );

  return { theme, toggleTheme };
}
