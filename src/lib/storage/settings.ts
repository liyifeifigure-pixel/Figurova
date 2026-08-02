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
  };
}

export async function loadSettings(): Promise<Settings> {
  const r = await get<{ key: string } & Partial<Settings>>("settings", KEY);
  if (!r) return defaultSettings();
  const { key, ...rest } = r;
  return { ...defaultSettings(), ...rest } as Settings;
}

export async function saveSettings(s: Settings): Promise<void> {
  await put("settings", { key: KEY, ...s });
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", theme === "dark");
}
