import { get, put } from "./db";
import type { Settings } from "@/lib/types";

const SETTINGS_KEY = "app";

export const DEFAULT_SETTINGS: Settings = {
  enabledWordbookIds: [],
  currentWordbookId: undefined,
  newPerDay: 20,
  dailyReviewCap: 0,
  theme: "light",
  themeTransition: true,
  spellTest: false,
  newWordMode: "normal",
  challengeGroupSize: 50,
  challengeWordbookId: undefined,
  challengeAutoNextMs: 400,
  fontWeightLatin: 800,
  fontWeightCjk: 400,
  soundEnabled: true,
  speechVolume: 1,
  speechRate: 0.7,
  clearOnLongPress: true,
  builtinsSeeded: false,
};

interface SettingsRecord {
  key: string;
  value: Settings;
}

export async function loadSettings(): Promise<Settings> {
  const rec = await get<SettingsRecord>("settings", SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(rec?.value ?? {}) };
}

export async function saveSettings(value: Settings): Promise<void> {
  await put<SettingsRecord>("settings", { key: SETTINGS_KEY, value });
}