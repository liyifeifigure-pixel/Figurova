import type { Settings, ThemeMode } from "../types";
import { get, put } from "./db";
import { applyThemePack, getPack, clearThemePack } from "../theme/packs";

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
    activeWordbookIds: ["cet4-core"],
    currentStudyWordbookId: "cet4-core",
    newPerDay: 10,
    reviewCap: 20,
    theme: prefersDark ? "dark" : "light",
    themePackId: "pink-orange",
    themeTransition: true,
    splashEnabled: true,
    algorithmId: "sm2",
    language: "zh",
    spellTest: true,
    spellTolerance: 80,
    lookupProvider: "cn",
    challengeGroupSize: 40,
    newWordMode: "normal",
    challengeHotkeys: "qwer",
    modeToggleHotkey: "F2",
    speechRate: 1,
    autoSpeak: true,
    autoAdvance: true,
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
  // 迁移：旧单词库 id → 多词库 ids
  if (typeof (migrated as any).activeWordbookId === "string" && !migrated.activeWordbookIds) {
    migrated.activeWordbookIds = [(migrated as any).activeWordbookId as string];
    migrated.currentStudyWordbookId = (migrated as any).activeWordbookId as string;
    delete (migrated as any).activeWordbookId;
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

/** 统一的外观应用入口：选了美化包则注入该包（包自带明暗），否则回退默认 light/dark。
 *  useFiwords / useTheme 都走这里，保证「美化包优先于明暗开关」的语义一致。 */
export function applyAppearance(s: Settings): void {
  if (typeof document === "undefined") return;
  if (s.themePackId && getPack(s.themePackId)) {
    applyThemePack(s.themePackId);
  } else {
    clearThemePack();
    applyTheme(s.theme);
  }
}
