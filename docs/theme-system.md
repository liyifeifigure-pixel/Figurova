# 主题切换方案 · 无闪烁 + 圆形扩散动画

> 框架无关，无第三方依赖。Electron / 浏览器通用。

---

## 一、CSS 变量制备

所有颜色通过 CSS 变量定义，值格式为 `R G B`（空格分隔），组件引用 `rgb(var(--xxx))`。

```css
:root {
  --color-background: 255 255 255;
  --color-foreground: 23 23 23;
  --color-card: 250 250 250;
  --color-border: 229 229 229;
  --color-muted: 245 245 245;
  --color-muted-foreground: 115 115 115;
  --color-accent: 59 130 246;
  --color-accent-foreground: 255 255 255;
}
.dark {
  --color-background: 18 18 18;
  --color-foreground: 250 250 250;
  --color-card: 28 28 28;
  --color-border: 64 64 64;
  --color-muted: 38 38 38;
  --color-muted-foreground: 163 163 163;
  --color-accent: 96 165 250;
  --color-accent-foreground: 23 23 23;
}

/* 组件只认变量，不写死色值 */
.card {
  background: rgb(var(--color-card));
  border: 1px solid rgb(var(--color-border));
  color: rgb(var(--color-foreground));
}
```

主题切换只需 `document.documentElement.classList.toggle("dark")`。

---

## 二、问题：切换时的闪烁

如果 CSS 里写了 `transition: all .15s`（很多组件都会有），切主题时颜色会从浅→深"动画"过去，表现为闪一下。

**解法：切换瞬间注入全局 `*{transition:none !important}`，强制重排后下一帧恢复。**

```js
function applyThemeInstant(mode) {
  const STYLE_ID = "__no_transition";
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }

  // 1. 注入 transition:none，冻结所有动画
  style.textContent = "*{transition:none !important;}";

  // 2. 切主题 class
  document.documentElement.classList.toggle("dark", mode === "dark");

  // 3. 强制重排——让"无过渡"状态先生效，下一行才会被 layout 捕获
  void document.documentElement.offsetHeight;

  // 4. 下一个渲染帧恢复 transition
  requestAnimationFrame(() => { style.textContent = ""; });
}
```

**原理**：浏览器在 `offsetHeight` 强制重排后提交一次"无过渡"的渲染帧，再在 `rAF` 里恢复过渡。用户看不到中间帧。

---

## 三、圆形扩散动画（核心）

直接复制 `#root` 作为遮罩，用 `clip-path: circle()` + Web Animations API 做扩散。

**不需要任何第三方库。** Web Animations API 是浏览器内置的 `Element.animate()`，所有现代浏览器都支持。

### 动画方向

| 方向 | 策略 |
|---|---|
| **浅→深** (toDark) | 克隆体套「深色」主题，从点击点 `circle(0)` 向外铺开到 `circle(全屏)` |
| **深→浅** (toLight) | 克隆体保持「深色」满屏覆盖，向内缩进到 `circle(0)`，底下露出已切好的浅色页面 |

### 完整代码（纯 JS，直接复制可用）

```js
/**
 * 主题切换 + 圆形扩散动画
 * @param {object} origin - 点击坐标 { x, y }，null 则不播放动画
 * @param {string} currentMode - 当前主题 "light" | "dark"
 * @param {function} persistFn - 持久化回调，可选
 */
function toggleTheme(origin, currentMode, persistFn) {
  const next = currentMode === "dark" ? "light" : "dark";
  const toDark = next === "dark";

  // 无坐标 → 无动画，直接切
  if (!origin) {
    applyThemeInstant(next);
    persistFn?.();
    return;
  }

  const live = document.getElementById("root");
  if (!live) { applyThemeInstant(next); persistFn?.(); return; }

  const { x, y } = origin;
  const w = window.innerWidth;
  const h = window.innerHeight;
  // 最大半径：从点击点到页面最远角的距离（对角线）
  const maxR = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));

  // 克隆整个 #root
  const clone = live.cloneNode(true);
  clone.removeAttribute("id");
  clone.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));

  let fromClip, toClip;

  if (toDark) {
    // === 浅→深 ===
    // 克隆体套深色主题，从点击点开始 circle(0)→满屏
    clone.classList.add("dark");
    clone.setAttribute("theme-mode", "dark");
    clone.style.cssText =
      `position:fixed;inset:0;z-index:9999;overflow:hidden;` +
      `pointer-events:none;will-change:clip-path;` +
      `background:rgb(var(--color-background));` +
      `clip-path:circle(0px at ${x}px ${y}px);`;
    fromClip = `circle(0px at ${x}px ${y}px)`;
    toClip   = `circle(${maxR}px at ${x}px ${y}px)`;
    // 真实页面保持浅色不动
  } else {
    // === 深→浅 ===
    // 克隆体保持深色满屏，向内缩进
    clone.classList.add("dark");
    clone.setAttribute("theme-mode", "dark");
    clone.style.cssText =
      `position:fixed;inset:0;z-index:9999;overflow:hidden;` +
      `pointer-events:none;will-change:clip-path;` +
      `background:rgb(var(--color-background));` +
      `clip-path:circle(${maxR}px at ${x}px ${y}px);`;
    fromClip = `circle(${maxR}px at ${x}px ${y}px)`;
    toClip   = `circle(0px at ${x}px ${y}px)`;
    // 真实页面先切到浅色（被满屏遮罩盖住，用户看不到）
    applyThemeInstant("light");
  }

  // 滚动位置对齐（遮罩必须跟真实页面对齐）
  try {
    const liveMain = live.querySelector(".app-main");
    const cloneMain = clone.querySelector(".app-main");
    if (liveMain && cloneMain) {
      cloneMain.scrollTop = liveMain.scrollTop;
    }
  } catch {}

  document.body.appendChild(clone);

  // Web Animations API：动画 clip-path
  const anim = clone.animate(
    [{ clipPath: fromClip }, { clipPath: toClip }],
    { duration: 500, easing: "cubic-bezier(0.4, 0, 0.2, 1)" }
  );

  const finish = () => {
    applyThemeInstant(next);                     // 真实页面切到新主题
    if (clone.parentNode) clone.parentNode.removeChild(clone); // 移除遮罩
    persistFn?.();
  };
  anim.addEventListener("finish", finish);
  anim.addEventListener("cancel", finish);
}
```

### 动画时序图解

```
浅→深 (toDark):
  t=0    克隆(深) circle(0) 贴在点击位置
  t=250  克隆(深) circle(50%) 向外铺开
  t=500  克隆(深) circle(全屏) 完全覆盖
         → finish: 真实页面 applyThemeInstant("dark") + 移除克隆

深→浅 (toLight):
  t=0    真实页面已切浅色; 克隆(深) circle(全屏) 覆盖
  t=250  克隆(深) circle(50%) 向内缩进
  t=500  克隆(深) circle(0) 缩到点击位置消失
         → finish: 真实页面已浅色, 移除克隆
```

---

## 四、React Hook 封装

```tsx
import { useState, useCallback } from "react";

export function useThemeToggle() {
  const [mode, setMode] = useState<"light" | "dark">(() => {
    // 从 localStorage 或系统偏好读取
    const saved = localStorage.getItem("theme-mode");
    if (saved === "dark" || saved === "light") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  const toggle = useCallback((origin?: { x: number; y: number }) => {
    toggleTheme(origin, mode, () => {
      setMode(mode === "dark" ? "light" : "dark");
      localStorage.setItem("theme-mode", mode === "dark" ? "light" : "dark");
    });
  }, [mode]);

  return { mode, toggle };
}

// 使用
function Navbar({ onToggle }) {
  return (
    <button onClick={e => onToggle({ x: e.clientX, y: e.clientY })}>
      切换主题
    </button>
  );
}
```

---

## 五、关键细节备忘

| 问题 | 解法 |
|---|---|
| 切换时颜色闪烁 | `applyThemeInstant` 注入 `transition:none`→强制重排→rAF 恢复 |
| 遮罩滚动错位 | 克隆后对齐 `.app-main` 的 `scrollTop` |
| 遮罩里出现重复 id | 克隆后 `removeAttribute("id")` |
| 遮罩被点击 | `pointer-events:none` |
| 深→浅时克隆变白 | 克隆体强制加 `.dark` class + `theme-mode="dark"`，不跟随真实页面的主题变化 |
| 动画可被 `esc` 中断 | 监听 `cancel` 事件，同样执行 finish |
