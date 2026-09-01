import type { ThemeMode } from "../types";

export interface ThemePack {
  id: string;
  name: string;
  mode: ThemeMode;
  vars: Record<string, string>;
}

const LIGHT: Record<string, string> = {
  "color-primary": "23 23 23",
  "color-primary-foreground": "255 255 255",
  "color-background": "255 255 255",
  "color-foreground": "23 23 23",
  "color-muted": "245 245 245",
  "color-muted-foreground": "115 115 115",
  "color-border": "229 229 229",
  "color-input": "250 250 250",
  "color-card": "250 250 250",
  "color-card-foreground": "23 23 23",
  "color-accent": "59 130 246",
  "color-accent-foreground": "255 255 255",
  "td-brand-color": "#3b82f6",
  "td-brand-color-hover": "#60a5fa",
  "td-brand-color-active": "#2563eb",
  "td-brand-color-light": "rgba(59, 130, 246, 0.1)",
};

const DARK: Record<string, string> = {
  "color-primary": "255 255 255",
  "color-primary-foreground": "23 23 23",
  "color-background": "18 18 18",
  "color-foreground": "250 250 250",
  "color-muted": "38 38 38",
  "color-muted-foreground": "163 163 163",
  "color-border": "64 64 64",
  "color-input": "38 38 38",
  "color-card": "28 28 28",
  "color-card-foreground": "250 250 250",
  "color-accent": "96 165 250",
  "color-accent-foreground": "23 23 23",
  "td-brand-color": "#60a5fa",
  "td-brand-color-hover": "#93c5fd",
  "td-brand-color-active": "#3b82f6",
  "td-brand-color-light": "rgba(96, 165, 250, 0.15)",
};

const AURORA: Record<string, string> = {
  "color-primary": "236 234 254",
  "color-primary-foreground": "30 27 75",
  "color-background": "17 15 35",
  "color-foreground": "237 233 254",
  "color-muted": "33 29 64",
  "color-muted-foreground": "167 161 209",
  "color-border": "52 46 92",
  "color-input": "33 29 64",
  "color-card": "26 22 53",
  "color-card-foreground": "237 233 254",
  "color-accent": "167 139 250",
  "color-accent-foreground": "255 255 255",
};

const PINK_ORANGE: Record<string, string> = {
  "color-primary": "74 42 42",
  "color-primary-foreground": "255 255 255",
  "color-background": "255 244 239",
  "color-background-image": "linear-gradient(180deg, #FFB3C7 0%, #FF9EC4 45%, #FFB37A 100%)",
  "color-foreground": "74 42 42",
  "color-muted": "255 240 235",
  "color-muted-foreground": "140 110 110",
  "color-border": "255 214 200",
  "color-input": "255 246 242",
  "color-card": "255 255 255",
  "color-card-foreground": "74 42 42",
  "color-accent": "232 93 117",
  "color-accent-foreground": "255 255 255",
  "color-glass-bg": "rgba(255, 255, 255, 0.35)",
  "color-glass-blur": "blur(18px)",
  "color-glass-border": "rgba(255, 255, 255, 0.45)",
  "color-glass-shadow": "6px 8px 20px rgba(80, 40, 50, 0.16), inset -1px -2px 3px rgba(90, 40, 55, 0.08)",
  "td-brand-color": "#8493B0",
  "td-brand-color-hover": "#94A3BE",
  "td-brand-color-active": "#74839E",
  "td-brand-color-light": "rgba(132, 147, 176, 0.16)",
};

export const BUILTIN_PACKS: ThemePack[] = [
  { id: "default-light", name: "默认 · 浅色", mode: "light", vars: LIGHT },
  { id: "default-dark", name: "默认 · 深色", mode: "dark", vars: DARK },
  { id: "aurora", name: "极光 Aurora", mode: "dark", vars: AURORA },
  { id: "pink-orange", name: "粉橙渐变", mode: "light", vars: PINK_ORANGE },
];

const PACK_MAP = new Map(BUILTIN_PACKS.map((p) => [p.id, p]));

export function getPack(id?: string): ThemePack | undefined {
  return id ? PACK_MAP.get(id) : undefined;
}

export function listPacks(): ThemePack[] {
  return BUILTIN_PACKS;
}

export const PACK_VAR_KEYS = [
  ...Object.keys(LIGHT),
  "color-background-image",
  "color-glass-bg",
  "color-glass-blur",
  "color-glass-border",
  "color-glass-shadow",
];

export function applyThemePack(id?: string): void {
  if (!id || typeof document === "undefined") return;
  const pack = getPack(id);
  if (!pack) return;
  for (const k of PACK_VAR_KEYS) document.documentElement.style.removeProperty(`--${k}`);
  const isDark = pack.mode === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.setAttribute("theme-mode", isDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme-pack", pack.id);
  for (const [k, v] of Object.entries(pack.vars)) {
    document.documentElement.style.setProperty(`--${k}`, v);
  }
}

export function clearThemePack(): void {
  if (typeof document === "undefined") return;
  document.documentElement.removeAttribute("data-theme-pack");
  const style = document.documentElement.style;
  for (const k of PACK_VAR_KEYS) style.removeProperty(`--${k}`);
}

const EXTRA_VAR_KEYS = [
  "color-background-image",
  "color-glass-bg",
  "color-glass-blur",
  "color-glass-border",
  "color-glass-shadow",
];

let packAnimSeq = 0;

function applyAppearanceToEl(el: HTMLElement, packId: string | undefined, theme: ThemeMode): void {
  for (const k of PACK_VAR_KEYS) el.style.removeProperty(`--${k}`);
  const pack = packId ? getPack(packId) : undefined;
  let isDark: boolean;
  let vars: Record<string, string> | undefined;
  if (pack) {
    isDark = pack.mode === "dark";
    vars = pack.vars;
  } else {
    isDark = theme === "dark";
    vars = isDark ? DARK : LIGHT;
  }
  if (vars) {
    for (const [k, v] of Object.entries(vars)) el.style.setProperty(`--${k}`, v);
  }
  for (const k of EXTRA_VAR_KEYS) {
    if (!vars || !(k in vars)) el.style.setProperty(`--${k}`, "initial");
  }
  el.classList.toggle("dark", isDark);
  el.setAttribute("theme-mode", isDark ? "dark" : "light");
}

function applyPackInstant(packId: string | undefined, theme: ThemeMode): void {
  const styleId = "__fiwords_no_transition";
  let style = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = styleId;
    document.head.appendChild(style);
  }
  style.textContent = "*{transition:none !important;}";
  if (packId && getPack(packId)) {
    applyThemePack(packId);
  } else {
    clearThemePack();
    const isDark = theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.setAttribute("theme-mode", isDark ? "dark" : "light");
  }
  void document.documentElement.offsetHeight;
  requestAnimationFrame(() => {
    style!.textContent = "";
  });
}

export function animatePackChange(
  packId: string | undefined,
  theme: ThemeMode,
  origin?: { x: number; y: number },
  onApplied?: () => void,
): void {
  const seq = ++packAnimSeq;

  const applyNow = () => {
    if (seq !== packAnimSeq) return;
    applyPackInstant(packId, theme);
    onApplied?.();
  };

  const live = document.getElementById("root");
  if (!live || !origin) {
    applyNow();
    return;
  }

  const x = origin.x;
  const y = origin.y;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const maxR = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));

  const clone = live.cloneNode(true) as HTMLElement;
  clone.removeAttribute("id");
  clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  clone.querySelector(".splash")?.remove();
  clone.style.cssText =
    `position:fixed;inset:0;z-index:9999;margin:0;overflow:hidden;` +
    `pointer-events:none;will-change:clip-path;` +
    `clip-path:circle(0px at ${x}px ${y}px);`;
  applyAppearanceToEl(clone, packId, theme);
  document.body.appendChild(clone);
  try {
    const scrollers = live.querySelectorAll(".app-main, .app-rail");
    const cloneScrollers = clone.querySelectorAll(".app-main, .app-rail");
    cloneScrollers.forEach((c, i) => {
      const src = scrollers[i] as HTMLElement | undefined;
      if (src) (c as HTMLElement).scrollTop = src.scrollTop;
    });
  } catch {
    /* 忽略 */
  }

  const anim = clone.animate(
    [
      { clipPath: `circle(0px at ${x}px ${y}px)` },
      { clipPath: `circle(${maxR}px at ${x}px ${y}px)` },
    ],
    { duration: 500, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
  );

  let applied = false;
  const done = () => {
    if (applied) return;
    applied = true;
    applyNow();
    if (clone.parentNode) clone.parentNode.removeChild(clone);
  };
  anim.addEventListener("finish", done);
  anim.addEventListener("cancel", done);
  window.setTimeout(done, 600);
}
