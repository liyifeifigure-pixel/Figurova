import { useCallback, useEffect, useState } from "react";
import type { ThemeMode } from "../lib/types";
import { loadSettings, saveSettings, defaultSettings, applyTheme } from "../lib/storage/settings";

export interface ThemeOrigin {
  x: number;
  y: number;
}

/** 主题钩子：读取/切换 白/黑 主题，并持久化。
 *  enabled=true 且提供了点击坐标时，使用圆形扩散动画过渡（约 0.5s）：
 *  页面保持旧主题，用「新主题色」从点击点 0→全屏 向外扩散覆盖，
 *  遮罩完全覆盖后再真正切换主题并移除遮罩，全程无可见闪烁。 */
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
        setTheme(next);
        applyTheme(next);
        const s = (await loadSettings()) ?? defaultSettings();
        await saveSettings({ ...s, theme: next });
      };

      const canAnimate = enabled && !!origin;
      if (!canAnimate) {
        await persist();
        return;
      }

      const x = origin!.x;
      const y = origin!.y;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const maxR = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));

      // 探测「新主题」的纯背景色：同步切换-读值-切回，浏览器不会重绘，无闪烁
      const nextIsDark = next === "dark";
      const wasDark = root.classList.contains("dark");
      if (wasDark !== nextIsDark) root.classList.toggle("dark", nextIsDark);
      const raw = getComputedStyle(root).getPropertyValue("--color-background").trim();
      const newBg = raw ? `rgb(${raw})` : nextIsDark ? "#121212" : "#ffffff";
      if (wasDark !== nextIsDark) root.classList.toggle("dark", wasDark);

      // 遮罩 = 新主题色，从点击点 0 半径向外扩散到全覆盖（页面此时仍是旧主题）
      const overlay = document.createElement("div");
      overlay.style.cssText =
        `position:fixed;inset:0;z-index:9999;pointer-events:none;background:${newBg};` +
        `will-change:clip-path;`;
      overlay.style.clipPath = `circle(0px at ${x}px ${y}px)`;
      document.body.appendChild(overlay);

      const anim = overlay.animate(
        [
          { clipPath: `circle(0px at ${x}px ${y}px)` },
          { clipPath: `circle(${maxR}px at ${x}px ${y}px)` },
        ],
        { duration: 500, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
      );

      const finish = () => {
        // 遮罩已全覆盖整屏：此刻切换真实主题并移除遮罩，无可见闪烁。
        // 临时关闭过渡，避免 body 的 background-color 0.3s 过渡产生二次渐变。
        root.style.transition = "none";
        document.body.style.transition = "none";
        setTheme(next);
        applyTheme(next);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        requestAnimationFrame(() => {
          root.style.transition = "";
          document.body.style.transition = "";
        });
        // 持久化（异步，不阻塞移除）
        loadSettings()
          .then((s) => saveSettings({ ...(s ?? defaultSettings()), theme: next }))
          .catch(() => {});
      };
      anim.addEventListener("finish", finish);
      anim.addEventListener("cancel", finish);
    },
    [theme, enabled],
  );

  return { theme, toggleTheme };
}
