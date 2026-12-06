/* ══════════════════════════════════════════════════════════════════════════════
   frame-reveal —「点按钮，按钮的框逐渐扩大成整页，新页面从框里扩散出来」

   与 shared-move 的分工：
     · shared-move  管「某个元素从 A 位置滑到 B 位置」（元素级 FLIP）
     · frame-reveal 管「一整页从一个小框里长出来」（容器级遮罩）
   两者可叠加（框长大的同时，页面内的元素各自飞位），但互不依赖 ——
   本文件零依赖，旋转坐标换算是内置的，不需要先引 shared-move。

   ── 一段动画，不是两段 ──────────────────────────────────────────────────────
   常见错误写法是把动画拆成两段串行：① 不透明面板从按钮长大到整壳，② 再让页面用
   clip-path 从按钮扩散。两段几何基准不同、各走各的时长，且强 ease-out 的
   `cubic-bezier(.22,.61,.36,1)` 前 130ms 就走完约 90% 行程（逐帧实测）⇒ 观感是
   「框唰地铺满 → 停一拍 → 页面才慢慢长」，中间还有一次「从按钮框重新长起」的断点。

   本实现只走一段，让两件事共用同一组关键帧、同一时长、同一缓动：
     · 「框」＝只有描边的定长元素 `.fr-frame`：从被点按钮的框 → 壳的矩形与圆角。
     · 「页面」＝壳上方一层遮罩，内容是**旧页面的整份克隆**，给它一个
       `clip-path: polygon(…)` 的**洞**（nonzero 缠绕：外圈顺时针 + 内圈逆时针），
       洞从按钮框 → 整壳。洞以外仍显示旧页面（旧页被"推"走而不是凭空消失），
       洞以里就是新页面。
   ⇒ 两者共用同一块矩形、同时开始、同时结束，天然同步。

   ⚠️ 洞必须用 polygon，不能用 `inset()`：
     `inset()` 只能向里裁（保留中心），做不出「只显示四周、中间留洞」。
     polygon 外圈顺时针 + 内圈逆时针在 nonzero 缠绕下正好挖洞，两端状态点数相同
     （各 10 点）⇒ 可插值。代价是洞的四个角是直角，由 `.fr-frame` 的圆角描边盖住。

   ⚠️ 遮罩必须是壳的 `cloneNode(true)`，且**保留原 id**：
     页面样式大量靠 `#app .xxx` 挂钩。遮罩必须复用壳的样式上下文与排版容器
     （flex 列 / padding / 边框 / 圆角 / 底色），去掉 id 就整页错版。
     重复 id 在文档里是允许的；`document.getElementById` 按文档序取第一个（真壳），
     遮罩是它的子元素，取到的仍是外层 —— 不影响调用方的路由渲染。
     壳没有 id 时无此顾虑。

   ⚠️ 遮罩必须在换页（render / innerHTML=''）**之后**才挂进壳，否则被一起清掉；
     但要在同一帧内挂好并落地起始态，中间不产生绘制 ⇒ 不会闪出新页面。

   ⚠️ 起始态必须 `void offsetWidth` 强制回流一次：
     否则浏览器把「起始值 → 终值」合并成一次样式变更，根本没有过渡。

   ⚠️ 壳背景透明时要给遮罩补底色：
     横版布局常把底色与径向光晕画在 body 上、壳自身 `background: transparent`。
     遮罩若透明，新页面会从遮罩的空隙透出来。见 `paintShellBG`。

   ⚠️ 倒放必须**提前抓快照**：
     正向的起点（按钮框）长在旧页面上，点击那一刻量得到；倒放的终点（按钮框）
     长在新页面上，要等换页之后才存在 —— 而那时旧页面已被清掉。两个需要的时刻
     正好相反 ⇒ 只能在导航前 `captureSnapshot()` 深克隆一份留着当遮罩原料。

   ⚠️ 倒放末段要把遮罩淡掉：
     收到按钮框大小时它仍是一块不透明色块，不淡出会「啪」地一下消失。

   ⚠️ 祖先带旋转时必须换算坐标：
     `position:fixed` 的包含块会变成带 transform 的祖先（例如移动端把 body
     `rotate(90deg)` 来实现横版），此时局部坐标被转了 90°，直接把
     `getBoundingClientRect()` 当 left/top 用，框会画到对角去。

   ── 安全兜底 ────────────────────────────────────────────────────────────────
   `prefers-reduced-motion: reduce` ⇒ 不播，直接执行 `navigate()`；
   中键 / 修饰键点击不拦截（交给浏览器原生行为）；
   动画进行中重复调用直接忽略；
   `cancel()` 可随时中止并清理。
   ══════════════════════════════════════════════════════════════════════════════ */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 矩形相对壳的四边内距 —— 用内距而非绝对坐标，两端状态点数一致才可插值 */
export interface Insets {
  W: number;
  H: number;
  t: number;
  r: number;
  b: number;
  l: number;
}

export interface FrameSnapshot {
  node: HTMLElement;
  scrollTop: number;
}

export interface FrameRevealOptions {
  /** 起点：被点击的按钮，框从它的矩形长出 */
  source: HTMLElement;
  /** 终点壳：通常是应用根容器（如 #app），框长大到它的矩形与圆角 */
  shell: HTMLElement;
  /**
   * 换页动作（改 hash / pushState / setState）。
   * 不传表示「同文档内已由调用方换好 DOM」——此时不等新内容，立刻开播。
   */
  navigate?: () => void;
  /** 新内容是否已就位；默认只认壳的子节点变化 */
  isReady?: () => boolean;
  /** 等新内容的最长毫秒，超时照常开播（默认 240） */
  patchTimeout?: number;
  /** 开播前的最终检查，返回 false 则放弃（如动画途中路由被改到别处） */
  shouldPlay?: () => boolean;
  /** 单段时长，毫秒（默认 480） */
  duration?: number;
  /** 缓动（默认 cubic-bezier(.25,.1,.25,1) ≈ ease） */
  easing?: string;
  /** 收尾余量，等过渡真正走完再拆层（默认 60） */
  tail?: number;
  /** 描边框颜色（默认取主题变量 --line，无则半透明白） */
  line?: string;
  /** 遮罩层叠层级（默认 55，描边框自动 +1） */
  zIndex?: number;
  /** 壳背景透明时的兜底底色（默认 #0c0e12） */
  fallbackBg?: string;
}

export interface FrameConcealOptions {
  /** 回收目标：新页面里的对应按钮 */
  target: HTMLElement;
  /** 壳（与正向同一个） */
  shell: HTMLElement;
  /** captureSnapshot() 的产物 —— 导航发生前抓的旧页面克隆 */
  snapshot: FrameSnapshot;
  duration?: number;
  easing?: string;
  tail?: number;
  /** 末段淡出时长，避免遮罩「啪」地消失（默认 130） */
  fade?: number;
  line?: string;
  zIndex?: number;
  fallbackBg?: string;
}

const DEFAULT_DURATION = 480;
const DEFAULT_EASING = 'cubic-bezier(.25,.1,.25,1)';
const DEFAULT_TAIL = 60;
const DEFAULT_FADE = 130;
const DEFAULT_PATCH_TIMEOUT = 240;
const DEFAULT_LINE = 'var(--line, rgba(255,255,255,.28))';
const DEFAULT_BG = '#0c0e12';

const COVER_ATTR = 'data-fr-cover';
const FRAME_CLASS = 'fr-frame';

interface Active {
  cover: HTMLElement | null;
  frame: HTMLElement | null;
  timers: number[];
  done: ((ok: boolean) => void) | null;
}

let active: Active | null = null;

function px(n: number): string {
  return Math.round(n * 100) / 100 + 'px';
}

export function prefersReducedMotion(): boolean {
  return !!(
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** 是否有动画正在播 —— 用来防连点、避免与同页其他过渡抢层 */
export function isRevealing(): boolean {
  return active !== null;
}

function isOpaque(color: string | null | undefined): boolean {
  return !!color && color !== 'transparent' && !/^rgba\(0,\s*0,\s*0,\s*0\)$/.test(color);
}

/* ── 坐标空间 ────────────────────────────────────────────────────────────────
   `.fr-frame` 是 position:fixed，遮罩的 clip-path 也按自身盒子算 —— 两者都在
   **包含块的局部坐标**里。祖先一旦带旋转，局部与屏幕就是两回事，直接混用会让
   框画到对角。只认 90° 倍数的纯旋转：90° 把轴对齐矩形仍映射成轴对齐矩形，
   换算可写成闭式；带缩放/斜切一律返回 0 保守处理 —— 宁可不动，不要乱飞。 */
export function ancestorQuarter(el: Element): number {
  let a = 1;
  let b = 0;
  let c = 0;
  let d = 1;
  let n = el.parentElement; // 从父级起算：不含元素自己即将写入的 transform
  while (n && n.nodeType === 1) {
    let t = '';
    try {
      t = getComputedStyle(n).transform;
    } catch {
      t = '';
    }
    if (t && t !== 'none') {
      const m = /^matrix\(([^)]+)\)$/.exec(t);
      if (m) {
        const v = m[1].split(',');
        const a2 = parseFloat(v[0]);
        const b2 = parseFloat(v[1]);
        const c2 = parseFloat(v[2]);
        const d2 = parseFloat(v[3]);
        const na = a * a2 + c * b2;
        const nb = b * a2 + d * b2;
        const nc = a * c2 + c * d2;
        const nd = b * c2 + d * d2;
        a = na;
        b = nb;
        c = nc;
        d = nd;
      }
    }
    n = n.parentElement;
  }
  const sx = Math.sqrt(a * a + b * b);
  const sy = Math.sqrt(c * c + d * d);
  if (Math.abs(sx - 1) > 0.02 || Math.abs(sy - 1) > 0.02) return 0; // 带缩放/斜切 ⇒ 不处理
  const deg = (Math.atan2(b, a) * 180) / Math.PI;
  const q = Math.round(deg / 90);
  if (Math.abs(deg - q * 90) > 2) return 0; // 非直角倍数 ⇒ 不处理
  return ((q % 4) + 4) % 4;
}

/**
 * 屏幕矩形 → 局部矩形（原点为 body 局部左上角）。
 * ⚠️ q≠0 时参照物必须是 `document.body`：旋转后 body 才是 fixed 子孙的包含块。
 */
function localRect(el: Element, q: number): Rect {
  const r = el.getBoundingClientRect();
  if (!q) return { x: r.left, y: r.top, w: r.width, h: r.height };
  const o = document.body.getBoundingClientRect();
  const l = r.left - o.left;
  const t = r.top - o.top;
  if (q === 1) return { x: t, y: o.width - l - r.width, w: r.height, h: r.width };
  if (q === 2) return { x: o.width - l - r.width, y: o.height - t - r.height, w: r.width, h: r.height };
  if (q === 3) return { x: o.height - t - r.height, y: l, w: r.height, h: r.width };
  return { x: l, y: t, w: r.width, h: r.height };
}

/** 元素相对壳的四边内距 */
function insetsOf(shell: Rect, el: Rect): Insets {
  return {
    W: shell.w,
    H: shell.h,
    t: Math.max(0, el.y - shell.y),
    r: Math.max(0, shell.x + shell.w - (el.x + el.w)),
    b: Math.max(0, shell.y + shell.h - (el.y + el.h)),
    l: Math.max(0, el.x - shell.x),
  };
}

/**
 * 正向：外圈整块（顺时针）+ 内圈洞（逆时针）⇒ nonzero 缠绕挖空。
 * 洞带圆角：起点贴合圆形按钮时是正圆，扩大过程中圆角按比例收到 0 变回矩形。
 * 每角固定点数 ⇒ 起终两个 polygon 点数一致，clip-path 才能插值。
 */
const CORNER_SEGS = 12;

function roundedHoleClip(ins: Insets, radius: number): string {
  const L = ins.l;
  const T = ins.t;
  const R = ins.W - ins.r;
  const B = ins.H - ins.b;
  const r = Math.max(0, Math.min(radius, (R - L) / 2, (B - T) / 2));
  const pts: string[] = [];
  // 逆时针一圈：左上角 → 左下角 → 右下角 → 右上角
  const arc = (cx: number, cy: number, from: number, to: number) => {
    for (let i = 0; i < CORNER_SEGS; i++) {
      const deg = from + ((to - from) * i) / (CORNER_SEGS - 1);
      const th = (deg * Math.PI) / 180;
      pts.push(px(cx + r * Math.cos(th)) + ' ' + px(cy + r * Math.sin(th)));
    }
  };
  arc(L + r, T + r, 270, 180);
  arc(L + r, B - r, 180, 90);
  arc(R - r, B - r, 90, 0);
  arc(R - r, T + r, 0, -90);

  const W = px(ins.W);
  const H = px(ins.H);
  return (
    'polygon(0px 0px, ' + W + ' 0px, ' + W + ' ' + H + ', 0px ' + H + ', 0px 0px, ' +
    pts.join(', ') + ', ' + pts[0] + ')'
  );
}

/**
 * 倒放：单个矩形（顺时针一圈，环绕数 1 ⇒ 矩形内可见、矩形外透明）。
 * 与 holeClip 严格镜像 —— 不是「在整块里挖洞」，而是「只留这一块」，
 * 所以遮罩会收缩，四周露出来的就是新页面。
 */
function boxClip(ins: Insets): string {
  const L = px(ins.l);
  const T = px(ins.t);
  const R = px(ins.W - ins.r);
  const B = px(ins.H - ins.b);
  return 'polygon(' + L + ' ' + T + ', ' + R + ' ' + T + ', ' + R + ' ' + B + ', ' + L + ' ' + B + ')';
}

/**
 * 壳自身背景透明时，把 body 上的底色/光晕搬到遮罩上。
 * 竖版通常壳自带底色（克隆自带）⇒ 直接返回。
 */
function paintShellBG(el: HTMLElement, shell: HTMLElement, fallback: string): void {
  const a = getComputedStyle(shell);
  if (isOpaque(a.backgroundColor)) return;
  const b = getComputedStyle(document.body);
  el.style.backgroundColor = isOpaque(b.backgroundColor) ? b.backgroundColor : fallback;
  el.style.backgroundImage = b.backgroundImage;
  el.style.backgroundPosition = b.backgroundPosition;
  el.style.backgroundSize = b.backgroundSize;
  el.style.backgroundRepeat = b.backgroundRepeat;
}

function makeCover(node: HTMLElement, shell: Rect, clip: string, scrollTop: number, fallbackBg: string): HTMLElement {
  node.setAttribute(COVER_ATTR, '');
  node.style.cssText +=
    ';position:fixed;pointer-events:none;overflow:hidden;margin:0;' +
    'left:' + px(shell.x) + ';top:' + px(shell.y) + ';' +
    'width:' + px(shell.w) + ';height:' + px(shell.h) + ';max-height:none;min-height:0;' +
    'clip-path:' + clip + ';';
  node.scrollTop = scrollTop; // cloneNode 不带 scrollTop，手动同步
  paintShellBG(node, node, fallbackBg);
  return node;
}

function makeFrame(
  r: Rect,
  radius: string,
  duration: number,
  easing: string,
  line: string,
  z: number
): HTMLElement {
  const el = document.createElement('div');
  el.className = FRAME_CLASS;
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText =
    'position:fixed;pointer-events:none;z-index:' + z + ';box-sizing:border-box;' +
    'background:transparent;border:1px solid ' + line + ';' +
    'border-radius:' + (radius || '0px') + ';' +
    'left:' + px(r.x) + ';top:' + px(r.y) + ';width:' + px(r.w) + ';height:' + px(r.h) + ';' +
    'transition:left ' + duration + 'ms ' + easing + ',top ' + duration + 'ms ' + easing +
    ',width ' + duration + 'ms ' + easing + ',height ' + duration + 'ms ' + easing +
    ',border-radius ' + duration + 'ms ' + easing + ';';
  return el;
}

/** 等新内容落到壳里：默认只认子节点变化，超时兜底 |
 *  之所以不能用固定延时：换页可能是同步渲染，也可能是异步取数，快慢差很多。 */
function nextPatch(shell: HTMLElement, isReady?: () => boolean, timeout = DEFAULT_PATCH_TIMEOUT): Promise<void> {
  return new Promise<void>((resolve) => {
    if (isReady && isReady()) {
      resolve();
      return;
    }
    let done = false;
    let timer = 0;
    let mo: MutationObserver | null = null;
    const finish = (): void => {
      if (done) return;
      done = true;
      if (mo) mo.disconnect();
      if (timer) clearTimeout(timer);
      resolve();
    };
    mo = new MutationObserver(() => {
      if (!isReady || isReady()) finish();
    });
    // subtree：换页可能只换壳内部的某个页面节点（如路由外壳不变、页面内容替换），
    // 只看直接子节点会等满 patchTimeout 才开播 —— 表现是「先闪新页，遮罩再盖上来」
    mo.observe(shell, { childList: true, subtree: true });
    timer = window.setTimeout(finish, timeout);
  });
}

function clean(ok = true): void {
  const s = active;
  active = null;
  if (!s) return;
  if (s.cover && s.cover.parentNode) s.cover.parentNode.removeChild(s.cover);
  if (s.frame && s.frame.parentNode) s.frame.parentNode.removeChild(s.frame);
  s.cover = null;
  s.frame = null;
  while (s.timers.length) {
    const id = s.timers.pop();
    if (id) clearTimeout(id);
  }
  if (s.done) s.done(ok);
  s.done = null;
}

/** 中止当前动画并清理（路由被别处接管、组件卸载时调用） */
export function cancel(): void {
  clean(false);
}

/**
 * 抓倒放用的快照：在**导航发生之前**把壳深克隆一份。
 * 只在「回退类控件被点 / popstate / 硬件返回键 / 页面就绪」这些时机调用，
 * 成本是一次 cloneNode，不影响正常交互。
 */
export function captureSnapshot(shell: HTMLElement): FrameSnapshot | null {
  if (active || !shell.firstElementChild) return null; // 正在播时不抓（壳里夹着遮罩）
  try {
    return { node: shell.cloneNode(true) as HTMLElement, scrollTop: shell.scrollTop };
  } catch {
    return null;
  }
}

/**
 * 正向：按钮框 → 整壳，新页面从洞中扩散出来。
 * 返回 Promise，动画结束（或被取消）时 resolve；`false` 表示没播（降级/被占用）。
 */
export async function reveal(o: FrameRevealOptions): Promise<boolean> {
  if (active) return false;
  if (prefersReducedMotion()) {
    o.navigate?.();
    return false;
  }

  const shell = o.shell;
  const q = ancestorQuarter(shell);
  const shellRect = localRect(shell, q);
  if (!shellRect.w || !shellRect.h) {
    o.navigate?.();
    return false;
  }

  const duration = o.duration ?? DEFAULT_DURATION;
  const easing = o.easing ?? DEFAULT_EASING;
  const tail = o.tail ?? DEFAULT_TAIL;
  const z = o.zIndex ?? 55;
  const line = o.line ?? DEFAULT_LINE;

  const srcRect = localRect(o.source, q);
  const seed = insetsOf(shellRect, srcRect);
  // 洞的起始圆角跟着被点元素走：圆形按钮 ⇒ 洞是正圆，不会出现「圆按钮配一个方洞」
  const srcRadiusRaw = getComputedStyle(o.source).borderTopLeftRadius;
  const srcRadius = srcRadiusRaw.includes("%")
    ? (Math.min(srcRect.w, srcRect.h) * parseFloat(srcRadiusRaw)) / 100
    : parseFloat(srcRadiusRaw) || 0;

  const state: Active = { cover: null, frame: null, timers: [], done: null };
  const finished = new Promise<boolean>((resolve) => {
    state.done = resolve;
  });
  active = state;

  // ── 遮罩＝旧页面的整份克隆（此刻壳里还是旧页面）──
  //    先建好、不挂载：换页会清空壳，挂载要等新内容就位（见下）
  const cover = makeCover(
    shell.cloneNode(true) as HTMLElement,
    shellRect,
    roundedHoleClip(seed, srcRadius),
    shell.scrollTop,
    o.fallbackBg ?? DEFAULT_BG
  );
  state.cover = cover;

  // ── 框：贴着被点按钮的描边，起始圆角＝按钮圆角 ──
  const frame = makeFrame(
    { x: srcRect.x, y: srcRect.y, w: srcRect.w, h: srcRect.h },
    getComputedStyle(o.source).borderTopLeftRadius,
    duration,
    easing,
    line,
    z + 1
  );
  state.frame = frame;
  document.body.appendChild(frame);

  // ── 换页 ──
  if (o.navigate) {
    const wait = nextPatch(shell, o.isReady, o.patchTimeout ?? DEFAULT_PATCH_TIMEOUT);
    o.navigate();
    await wait;
  }
  if (active !== state) return finished; // 等待期间被 cancel()
  if (o.shouldPlay && !o.shouldPlay()) {
    clean(false);
    return finished;
  }

  // ── 开播：遮罩与框同时、同长、同缓动 ──
  const q2 = ancestorQuarter(shell);
  const shellNow = localRect(shell, q2);

  shell.appendChild(cover); // 排在渲染出的新页面之后；fixed ⇒ 不参与布局、不被 overflow 裁切
  cover.scrollTop = 0;

  void cover.offsetWidth; // 起始态落地一次，否则起终态被合并、没有过渡
  void frame.offsetWidth;

  cover.style.transition = 'clip-path ' + duration + 'ms ' + easing;
  cover.style.clipPath = roundedHoleClip({ W: shellNow.w, H: shellNow.h, t: 0, r: 0, b: 0, l: 0 }, 0);

  frame.style.left = px(shellNow.x);
  frame.style.top = px(shellNow.y);
  frame.style.width = px(shellNow.w);
  frame.style.height = px(shellNow.h);
  frame.style.borderRadius = getComputedStyle(shell).borderTopLeftRadius;

  state.timers.push(
    window.setTimeout(() => {
      if (active === state) clean(true);
    }, duration + tail)
  );

  return finished;
}

/**
 * 倒放：遮罩（快照＝旧页面）从整壳收缩到新页面对应按钮的框，描边框同步收回。
 * 起点/终点/时长/缓动与正向严格对称 ⇒ 观感是「页面缩回按钮那么大，主页从四周填进来」。
 * 返回 false 表示没播。
 */
export function conceal(o: FrameConcealOptions): boolean {
  if (active || prefersReducedMotion()) return false;

  const shell = o.shell;
  const q = ancestorQuarter(shell);
  const shellRect = localRect(shell, q);
  const targetRect = localRect(o.target, q);
  if (!shellRect.w || !shellRect.h) return false;

  const duration = o.duration ?? DEFAULT_DURATION;
  const easing = o.easing ?? DEFAULT_EASING;
  const tail = o.tail ?? DEFAULT_TAIL;
  const fade = o.fade ?? DEFAULT_FADE;
  const z = o.zIndex ?? 55;
  const line = o.line ?? DEFAULT_LINE;

  const state: Active = { cover: null, frame: null, timers: [], done: null };
  active = state;

  const cover = makeCover(
    o.snapshot.node,
    shellRect,
    boxClip({ W: shellRect.w, H: shellRect.h, t: 0, r: 0, b: 0, l: 0 }),
    o.snapshot.scrollTop,
    o.fallbackBg ?? DEFAULT_BG
  );
  state.cover = cover;

  const frame = makeFrame(
    { x: shellRect.x, y: shellRect.y, w: shellRect.w, h: shellRect.h },
    getComputedStyle(shell).borderTopLeftRadius,
    duration,
    easing,
    line,
    z + 1
  );
  state.frame = frame;
  document.body.appendChild(frame);

  shell.appendChild(cover); // 排在新页面之后 ⇒ 盖住它
  void cover.offsetWidth; // 起始态落地一次
  void frame.offsetWidth;

  const end = insetsOf(shellRect, targetRect);

  // 末段淡出：收到按钮框大小时它仍是不透明一块，不淡掉会「啪」地一下消失
  cover.style.transition =
    'clip-path ' + duration + 'ms ' + easing + ',opacity ' + fade + 'ms linear ' + Math.max(0, duration - fade) + 'ms';
  cover.style.clipPath = boxClip(end);
  cover.style.opacity = '0';

  frame.style.left = px(targetRect.x);
  frame.style.top = px(targetRect.y);
  frame.style.width = px(targetRect.w);
  frame.style.height = px(targetRect.h);
  frame.style.borderRadius = getComputedStyle(o.target).borderTopLeftRadius;

  state.timers.push(
    window.setTimeout(() => {
      if (active === state) clean(true);
    }, duration + tail)
  );

  return true;
}
