import type { ThemePackId } from "./store";

// 原生 CSS 光标，将 32 × 32 路径缩放至 26 × 26，热点按显示像素定位。箭头沿 x = y 镜像。
const arrow = "M3 7 Q1 1 7 3 L28 13 Q32 15 28 17 L21 20 Q20.3 20.3 20 21 L17 28 Q15 32 13 28 Z";
const hand = "M9 16V7C9 2 15 2 15 7V12Q18 10 20 13Q23 12 25 15Q29 15 28 21Q27 29 21 29H14Q10 29 7 24L3 18C1 14 5 12 9 16Z";
const press = "M9 18V10C9 5 15 5 15 10V14Q18 12 20 15Q23 14 25 17Q29 17 28 22L26 26Q25 29 21 29H14Q10 29 8 25L3 20C1 16 5 14 9 18Z";
const grab = "M8 17L5 9C4 5 8 4 10 8L12 12L11 6C11 2 16 2 16 6L17 12L18 6C19 2 24 4 23 9L22 14L25 11C28 8 31 11 28 16L26 23Q24 29 18 29H14Q9 29 6 24L3 19C1 15 5 13 8 17Z";
const hold = "M5 17V13Q6 8 11 11Q12 6 17 9Q20 6 23 11Q29 10 27 18L26 23Q25 28 19 28H12Q6 28 4 22Q1 16 5 17Z";
const caret = "M11 5Q16 5 16 10V22Q16 27 11 27M21 5Q16 5 16 10M16 22Q16 27 21 27";

export function applyCursors(pack: ThemePackId, dark: boolean) {
  if (/Android/i.test(navigator.userAgent)) return;
  const [fill, line, accent] = pack === "aurora" ? ["#322754","#e1d9ff","#75edcf"]
    : pack === "pink-orange" ? ["#fff1ce","#77364a","#ff819a"]
    : dark ? ["#382d3a","#fff5da","#f8acaa"] : ["#fff9ea","#432f35","#fdab88"];

  const frames: string[] = [];
  function cursor(name: string, body: string, hotspot: string, fallback: string) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 32 32">' +
      '<g stroke="' + line + '" stroke-width="2" fill="' + fill + '" stroke-linejoin="round" stroke-linecap="round">' +
      body + '</g></svg>';
    const url = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") ' + hotspot + ', ' + fallback;
    if (name === "frame") frames.push(url);
    else document.documentElement.style.setProperty("--cursor-" + name, url);
  }
  const path = (d: string) => '<path d="' + d + '"/>';
  cursor("arrow", path(arrow), "3 3", "default");
  // 以箭尖为缩放中心，按下时不移动热点。
  for (let i = 0; i <= 12; i++) {
    const scale = (1 - 0.18 * i / 12).toFixed(3);
    cursor("frame", '<path transform="translate(3 3) scale(' + scale +
      ') translate(-3 -3)" d="' + arrow + '"/>', "3 3", "default");
  }
  arrowFrames = frames;
  document.documentElement.style.setProperty("--cursor-arrow-down", frames[12]);
  cursor("hand", path(hand), "10 3", "pointer");
  cursor("press", path(press), "10 6", "pointer");
  cursor("grab", path(grab), "13 13", "grab");
  cursor("hold", path(hold), "13 13", "grabbing");
  cursor("text", '<path fill="none" stroke-width="4" d="' + caret + '"/>' +
    '<path fill="none" stroke="' + fill + '" stroke-width="1.7" d="' + caret + '"/>', "13 13", "text");
  cursor("ban", '<circle cx="16" cy="16" r="11"/><path stroke="' + accent +
    '" stroke-width="4" d="M10 10L22 22"/>', "13 13", "not-allowed");
}

let arrowFrames: string[] = [];

export function installDesktopCursor() {
  if (/Android/i.test(navigator.userAgent)) return;
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let amount = 0;
  let held = false;
  let releasing = false;

  function reset() {
    cancelAnimationFrame(frame);
    held = releasing = false;
    amount = 0;
    root.style.removeProperty("--cursor-motion");
  }

  function animate(target: number) {
    cancelAnimationFrame(frame);
    const from = amount;
    const start = performance.now();
    const duration = target ? 85 : 155;
    function tick(now: number) {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      amount = from + (target - from) * eased;
      root.style.setProperty("--cursor-motion", arrowFrames[Math.round(amount * 12)]);
      if (t < 1) frame = requestAnimationFrame(tick);
      else if (!target) reset();
      else if (releasing) animate(0);
    }
    tick(start);
  }

  // 短按也先完成收缩，避免快速点击只显示一帧。
  function release() {
    if (!held) return;
    held = false;
    releasing = true;
    if (amount === 1) animate(0);
  }
  window.addEventListener("contextmenu", e => e.preventDefault(), true);
  window.addEventListener("mousedown", e => {
    if (e.button !== 0 || !(e.target instanceof Element)) return;
    const current = getComputedStyle(e.target).cursor;
    if (!current.endsWith("3 3, default")) return;
    held = true;
    releasing = false;
    animate(1);
  }, true);
  window.addEventListener("mouseup", e => { if (e.button === 0) release(); }, true);
  window.addEventListener("mousemove", e => { if (!(e.buttons & 1)) release(); }, true);
  window.addEventListener("blur", reset);
  window.addEventListener("pointercancel", reset);
}
