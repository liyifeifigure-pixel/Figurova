import { applyCursors } from "./cursors";
import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "system";
export type ThemePackId = "default" | "aurora" | "pink-orange";

const MODE_KEY = "figurova:theme";
const PACK_KEY = "figurova:theme-pack";

/** 主题包自带的明暗属性；default 不限定，跟随用户的浅/深/系统选择 */
const PACK_MODE: Record<ThemePackId, Exclude<ThemeMode, "system"> | null> = {
  default: null,
  aurora: "dark",
  "pink-orange": "light",
};

function systemPrefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** 把用户选择折算成实际的明暗 */
function resolveDark(mode: ThemeMode): boolean {
  return mode === "system" ? systemPrefersDark() : mode === "dark";
}

function isPackId(value: string | null): value is ThemePackId {
  return value === "default" || value === "aurora" || value === "pink-orange";
}

function readInitialMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch {
    // localStorage 不可用时退回系统偏好
  }
  return "system";
}

function readInitialPack(): ThemePackId {
  try {
    const saved = localStorage.getItem(PACK_KEY);
    if (isPackId(saved)) return saved;
  } catch {
    // 同上
  }
  return "default";
}

/**
 * 把主题写到 DOM 与 localStorage。与 store 分离，便于在首帧前同步调用。
 * 明暗由主题包决定（包固定了明暗），没选包时才用用户的浅/深选择。
 */
export function applyAppearance(pack: ThemePackId, mode: ThemeMode): boolean {
  const root = document.documentElement;
  if (pack === "default") root.removeAttribute("data-theme-pack");
  else root.setAttribute("data-theme-pack", pack);
  const forced = PACK_MODE[pack];
  const isDark = forced ? forced === "dark" : resolveDark(mode);
  root.classList.toggle("dark", isDark);
  applyCursors(pack, isDark);
  root.style.colorScheme = isDark ? "dark" : "light";
  try {
    localStorage.setItem(MODE_KEY, mode);
    localStorage.setItem(PACK_KEY, pack);
  } catch {
    // 忽略写入失败
  }
  return isDark;
}

interface ThemeState {
  /** 用户选的浅色 / 深色 / 跟随系统，仅在 pack 为 default 时生效 */
  mode: ThemeMode;
  pack: ThemePackId;
  /** 实际生效的明暗，供切换按钮显示图标用 */
  isDark: boolean;
  setPack: (pack: ThemePackId) => void;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
}

const initialMode = readInitialMode();
const initialPack = readInitialPack();

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: initialMode,
  pack: initialPack,
  isDark: (() => {
    const forced = PACK_MODE[initialPack];
    return forced ? forced === "dark" : resolveDark(initialMode);
  })(),
  setPack: (pack) => {
    const isDark = applyAppearance(pack, get().mode);
    set({ pack, isDark });
  },
  setMode: (mode) => {
    const isDark = applyAppearance(get().pack, mode);
    set({ mode, isDark });
  },
  toggle: () => {
    const { isDark } = get();
    // 在主题包里点切换就退回默认主题，并直接切到当前明暗的反面
    const nextMode: Exclude<ThemeMode, "system"> = isDark ? "light" : "dark";
    applyAppearance("default", nextMode);
    set({ pack: "default", mode: nextMode, isDark: nextMode === "dark" });
  },
}));

// 跟随系统时，系统明暗一变就同步（桌面与安卓都走 matchMedia）
if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", () => {
    const { pack, mode } = useThemeStore.getState();
    if (pack !== "default" || mode !== "system") return;
    useThemeStore.setState({ isDark: applyAppearance(pack, mode) });
  });
}