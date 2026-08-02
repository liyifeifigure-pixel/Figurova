import { useCallback, useEffect, useState } from "react";
import type { ThemeMode } from "../lib/types";
import { loadSettings, saveSettings, defaultSettings, applyTheme } from "../lib/storage/settings";

export interface ThemeOrigin {
  x: number;
  y: number;
}

/** 主题钩子：读取/切换 白/黑 主题，并持久化。
 *  enabled=true 且提供了点击坐标时，使用圆形扩散动画过渡（约 0.5s）。 */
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

      const swap = async () => {
        setTheme(next);
        applyTheme(next);
        const s = (await loadSettings()) ?? defaultSettings();
        await saveSettings({ ...s, theme: next });
      };

      const canAnimate =
        enabled &&
        !!origin &&
        typeof document !== "undefined" &&
        typeof (document as any).elementFromPoint === "function";

      if (!canAnimate) {
        await swap();
        return;
      }

      const x = origin!.x;
      const y = origin!.y;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const maxR = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));

      // 切换前的旧主题背景色（用于扩散遮罩，使过渡更连贯）
      const bgRaw = getComputedStyle(root).getPropertyValue("--color-background").trim();
      const oldBg = bgRaw ? `rgb(${bgRaw})` : "#000";

      // 先真正切换主题（内容在遮罩下更新）
      await swap();

      const overlay = document.createElement("div");
      overlay.style.cssText =
        `position:fixed;inset:0;z-index:9999;pointer-events:none;background:${oldBg};` +
        `will-change:clip-path;`;
      overlay.style.clipPath = `circle(${maxR}px at ${x}px ${y}px)`;
      document.body.appendChild(overlay);

      const anim = overlay.animate(
        [
          { clipPath: `circle(${maxR}px at ${x}px ${y}px)` },
          { clipPath: `circle(0px at ${x}px ${y}px)` },
        ],
        { duration: 500, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
      );
      const cleanup = () => {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      };
      anim.addEventListener("finish", cleanup);
      anim.addEventListener("cancel", cleanup);
    },
    [theme, enabled],
  );

  return { theme, toggleTheme };
}
