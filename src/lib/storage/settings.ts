import type { Settings, ThemeMode } from "../types";
import { get, put } from "./db";

const KEY = "current";

export function defaultSettings(): Settings {
  let prefersDark = false;
  try {
    prefersDark =
      typeof window !== "undefined" &&
      !!window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    prefersDark = false;
  }
  return {
    activeWordbookId: "cet4-core",
    newPerDay: 10,
    reviewCap: 20,
    theme: prefersDark ? "dark" : "light",
    themeTransition: true,
    algorithmId: "sm2",
    language: "zh",
    spellTest: false,
    spellTolerance: 80,
    lookupProvider: "cn",
  };
}

export async function loadSettings(): Promise<Settings> {
  const r = await get<{ key: string } & Partial<Settings>>("settings", KEY);
  if (!r) return defaultSettings();
  const { key, ...rest } = r;
  // 迁移：旧英文源 -> 中文词典。老用户已持久化 freedictionary/wiktionary，
  // 否则新默认值被旧设置覆盖，打开新 exe 仍走英文源（查中文查不到 / 查英文全英）。
  const migrated = { ...rest } as Partial<Settings>;
  if (migrated.lookupProvider === "freedictionary" || migrated.lookupProvider === "wiktionary") {
    migrated.lookupProvider = "cn";
  }
  return { ...defaultSettings(), ...migrated } as Settings;
}

export async function saveSettings(s: Settings): Promise<void> {
  await put("settings", { key: KEY, ...s });
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const isDark = theme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  // TDesign 暗色依赖 :root[theme-mode='dark']，需同步设置该属性
  document.documentElement.setAttribute("theme-mode", isDark ? "dark" : "light");
}
