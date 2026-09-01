import type { WordEntry } from "./types";
import type { Grade } from "./srs/types";

export interface SessionItem {
  key: string;
  entry: WordEntry;
  isNew: boolean;
}

export interface SessionState {
  date: string;
  queue: SessionItem[];
  idx: number;
  doneWords: string[];
  done: boolean;
  results: { word: string; grade: Grade; correct: boolean }[];
}

const PREFIX = "fiwords:session:";

export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function saveSession(wordbookId: string, state: SessionState): void {
  try {
    localStorage.setItem(PREFIX + wordbookId, JSON.stringify(state));
  } catch {
    // localStorage may be full or unavailable
  }
}

export function loadSession(wordbookId: string): SessionState | null {
  try {
    const raw = localStorage.getItem(PREFIX + wordbookId);
    if (!raw) return null;
    const state = JSON.parse(raw) as SessionState;
    if (state.date !== todayStr()) return null;
    return state;
  } catch {
    return null;
  }
}

export function clearSession(wordbookId: string): void {
  try {
    localStorage.removeItem(PREFIX + wordbookId);
  } catch {
    // ignore
  }
}
