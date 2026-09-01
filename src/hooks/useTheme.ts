import { useCallback, useEffect, useState } from "react";
import type { ThemeMode } from "../lib/types";
import { loadSettings, saveSettings, defaultSettings, applyTheme, applyAppearance } from "../lib/storage/settings";
import { getPack } from "../lib/theme/packs";

export interface ThemeOrigin {
  x: number;
  y: number;
}

function applyThemeInstant(t: ThemeMode) {
  const styleId = "__fiwords_no_transition";
  let style = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = styleId;
    document.head.appendChild(style);
  }
  style.textContent = "*{transition:none !important;}";
  applyTheme(t);
  void document.documentElement.offsetHeight;
  requestAnimationFrame(() => {
    style!.textContent = "";
  });
}

export function useTheme(enabled = true) {
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    loadSettings().then((s) => {
      const cur = s ?? defaultSettings();
      const pack = cur.themePackId ? getPack(cur.themePackId) : undefined;
      setTheme(pack?.mode ?? cur.theme);
      applyAppearance(cur);
    });
  }, []);

  const toggleTheme = useCallback(
    async (origin?: ThemeOrigin) => {
      const next: ThemeMode = theme === "dark" ? "light" : "dark";
      const toDark = next === "dark";

      const persist = async () => {
        const s = (await loadSettings()) ?? defaultSettings();
        await saveSettings({ ...s, theme: next });
      };

      const canAnimate = enabled && !!origin && !!document.getElementById;
      if (!canAnimate) {
        setTheme(next);
        applyThemeInstant(next);
        await persist();
        return;
      }

      const live = document.getElementById("root");
      if (!live) {
        setTheme(next);
        applyThemeInstant(next);
        await persist();
        return;
      }

      const x = origin!.x;
      const y = origin!.y;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const maxR = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));

      const clone = live.cloneNode(true) as HTMLElement;
      clone.removeAttribute("id");
      clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));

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
        clone.classList.add("dark");
        clone.setAttribute("theme-mode", "dark");
        clone.style.cssText =
          `position:fixed;inset:0;z-index:9999;margin:0;overflow:hidden;` +
          `pointer-events:none;will-change:clip-path;` +
          `background:rgb(var(--color-background));color:rgb(var(--color-foreground));` +
          `clip-path:circle(${maxR}px at ${x}px ${y}px);`;
        fromClip = `circle(${maxR}px at ${x}px ${y}px)`;
        toClip = `circle(0px at ${x}px ${y}px)`;
        applyThemeInstant("light");
      }

      document.body.appendChild(clone);

      try {
        const liveMain = live.querySelector(".app-main");
        const cloneMain = clone.querySelector(".app-main");
        if (liveMain && cloneMain) {
          (cloneMain as HTMLElement).scrollTop = (liveMain as HTMLElement).scrollTop;
        }
      } catch {
        /* 忽略 */
      }

      const anim = clone.animate(
        [{ clipPath: fromClip }, { clipPath: toClip }],
        { duration: 500, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
      );

      const finish = () => {
        applyThemeInstant(next);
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
