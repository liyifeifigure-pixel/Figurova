import { useCallback, useEffect, useState } from "react";
import type { ThemeMode } from "../lib/types";
import { loadSettings, saveSettings, defaultSettings, applyTheme } from "../lib/storage/settings";

/** 主题钩子：读取/切换 白/黑 主题，并持久化 */
export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    loadSettings().then((s) => {
      const t = s?.theme ?? defaultSettings().theme;
      setTheme(t);
      applyTheme(t);
    });
  }, []);

  const toggleTheme = useCallback(async () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    const s = (await loadSettings()) ?? defaultSettings();
    await saveSettings({ ...s, theme: next });
  }, [theme]);

  return { theme, toggleTheme };
}
