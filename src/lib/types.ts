import type { SrsState } from "./srs/types";
import type { Lang } from "./i18n/types";

export interface WordEntry {
  word: string;
  phonetic?: string;
  phoneticUk?: string;
  meaning: string;
  example?: string;
  exampleCn?: string;
  formula?: string;
  detail?: string;
  raw?: Record<string, string>;
}

export interface Wordbook {
  id: string;
  name: string;
  description?: string;
  author?: string;
  version?: string;
  fields: string[];
  entries: WordEntry[];
  builtin?: boolean;
  importedAt?: string;
  kind?: "word" | "formula";
}

export type ThemeMode = "light" | "dark";

export interface Settings {
  activeWordbookIds: string[];
  currentStudyWordbookId?: string;
  newPerDay: number;
  reviewCap: number;
  theme: ThemeMode;
  themePackId?: string;
  themeTransition: boolean;
  splashEnabled: boolean;
  algorithmId: string;
  language: Lang;
  spellTest: boolean;
  spellTolerance: number;
  challengeGroupSize: number;
  newWordMode: "normal" | "type";
  challengeHotkeys: string;
  modeToggleHotkey: string;
  lookupProvider: string;
  speechRate: number;
  autoSpeak: boolean;
  autoAdvance: boolean;
}

export interface Progress {
  wordbookId: string;
  wordId: string;
  state: SrsState;
  reviewCount: number;
  lastReviewDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Checkin {
  date: string;
  newDone: number;
  reviewDone: number;
  correctCount: number;
  totalDone: number;
}

export interface MemoryFile {
  app: "fiwords";
  format: "memory";
  version: 1;
  exportedAt: string;
  settings: Settings;
  wordbookIds: string[];
  progress: Progress[];
  checkins: Checkin[];
}
