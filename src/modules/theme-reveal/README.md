# theme-reveal

主题切换的**圆形扩散**效果：点击后，新主题从鼠标位置长出来，一圈圈覆盖掉旧主题。

真动画（`clip-path: circle()` + Web Animations API），不是图片、不是遮罩 PNG。

## 文件清单

| 文件 | 作用 | 依赖 |
| --- | --- | --- |
| `theme-reveal.ts` | 核心引擎，纯 DOM 实现 | **零依赖** |
| `theme-reveal.css` | 全局伪元素规则（**必需**） | 无 |
| `useThemeReveal.ts` | React Hook 封装（自动包 `flushSync`） | `react`、`react-dom` |
| `index.ts` | 统一出口，顺带引入 CSS | 无 |
| `demo.html` | 单文件演示，双击即可打开 | 无 |

只用原生 JS 的话，拷 `theme-reveal.ts` + `theme-reveal.css` 两个文件就够了。
用 React 就再加 `useThemeReveal.ts`。

## 浏览器支持

依赖 View Transitions API：Chrome / Edge 111+、Safari 18+、Android WebView（Chromium 内核）。
**不支持的环境会自动降级为直接切换**，不播动画、不报错、不需要你写兼容分支。

> Electron / Tauri(Windows) 用的是 WebView2，内核是 Chromium，支持。

## 接入：React

```tsx
import { useThemeReveal } from "./theme-reveal";

function ThemeButton() {
  const [mode, setMode] = useState<"light" | "dark">("light");
  const { revealFromEvent } = useThemeReveal();

  // 必须在 startViewTransition 回调里同步改完 DOM
  const toggle = () => {
    const next = mode === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    setMode(next);
  };

  return (
    <button onClick={(e) => revealFromEvent(e, toggle)}>
      {mode === "dark" ? "浅色" : "深色"}
    </button>
  );
}
```

如果你用 Zustand / Redux / Context，把 `toggle` 换成对应的 action 即可，
Hook 内部已经用 `flushSync` 包好了，不需要你额外处理。

## 接入：原生 JS

```js
import { runThemeReveal, revealOriginFromEvent } from "./theme-reveal";

btn.addEventListener("click", (event) => {
  const origin = revealOriginFromEvent(event);

  runThemeReveal({
    origin,
    applyChange: () => {
      // 同步改 DOM —— 这一步必须同步，否则快照抓到的还是旧主题
      const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
    },
  });
});
```

记得在入口 import 一次 `theme-reveal.css`。

## 选项

```ts
runThemeReveal({
  origin,                    // { x, y } 扩散圆心
  applyChange,               // () => void，同步应用主题变更
  duration: (r) => r * 0.55, // number 或 (radius) => number，默认 320~700ms 随半径缩放
  easing: "cubic-bezier(0.4, 0, 0.2, 1)",
  instant: false,            // true 则跳过动画
});
```

辅助导出：

- `revealOriginFromEvent(event)` —— 从点击事件取圆心。键盘触发（Enter/Space）时事件坐标是 0，
  它会自动退回元素中心，避免从屏幕左上角怪异地扩散。
- `supportsThemeReveal()` —— 当前环境是否支持。
- `coverRadius(origin)` —— 圆心到视口最远角的距离，即铺满所需半径。
- `cancelThemeReveal()` —— 取消正在播放的扩散动画。

## 原理

`document.startViewTransition()` 会把 DOM 变更**前**和**后**各截一张根快照，叠在一起做过渡。
默认行为是两张快照交叉淡入 —— 那会糊成一片灰，必须关掉（`theme-reveal.css` 里那三行）：

```css
::view-transition-old(root),
::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;   /* 不改这条，两层会用 plus-lighter 混色 */
}
```

关掉之后，只给「变更后」那张快照加动画，让它以圆心为起点把圆形裁剪区域从 0 撑到铺满：

```js
document.documentElement.animate(
  { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
  { duration, easing, pseudoElement: "::view-transition-new(root)" },
);
```

旧快照留在底下不动，于是新主题看起来就是「长出来」的。

## 几个容易踩的点

1. **`applyChange` 必须同步改完 DOM。** 异步（`await`、`setTimeout`）会让快照抓到旧主题。
   React 里这就是 `flushSync` 存在的原因 —— Hook 已经替你包好了。
2. **CSS 那三行不能省。** 少了 `mix-blend-mode: normal`，过渡期间整屏会发灰发白。
3. **半径要算到最远角**，只算到最远边会在角落留下没铺满的缺口。
4. **连点要取消上一段动画**，否则两次 `clip-path` 会同时作用在一个伪元素上打架。
5. **尊重 `prefers-reduced-motion`**，否则对前庭敏感的用户不友好（引擎已内置处理）。