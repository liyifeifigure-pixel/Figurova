# frame-reveal

点击某个按钮时，**按钮的框逐渐扩大成整页，新页面从框里扩散出来**；返回时原样倒放，整页收缩回那个按钮。

纯 DOM + CSS transition，只动 `clip-path`、描边盒的四个边距和 `opacity`，不重建布局。

## 文件清单

| 文件 | 作用 | 依赖 |
| --- | --- | --- |
| `frame-reveal.ts` | 核心引擎，零依赖 | 无 |
| `useFrameReveal.ts` | React Hook | `react` |
| `index.ts` | 统一出口 | 无 |
| `demo.html` | 单文件演示：正向 + 倒放，双击即开 | 无 |

用原生 JS 拷 `frame-reveal.ts` 一个文件就够，不需要 CSS —— 样式全部由引擎写在行内。

## 与 shared-move 的分工

| | 管什么 | 典型场景 |
| --- | --- | --- |
| `shared-move` | 单个元素从 A 位置滑/缩到 B 位置 | 列表重排、图标飞入详情页 |
| `frame-reveal` | 一整页从一个小框里长出来 | 点卡片进详情、点入口进子页面 |

两者可叠加（框长大的同时，页面内元素各自飞位），但**互不依赖**：`frame-reveal` 内置了旋转坐标换算，不需要先引 `shared-move`。

## 原理

一段动画，不是两段。

```
框   .fr-frame  ：被点按钮的矩形 → 壳的矩形与圆角（左/上/宽/高/圆角，同一条 transition）
页面 遮罩层      ：clip-path 的「洞」从按钮框 → 整壳（同时长、同缓动）
```

遮罩层的内容是**旧页面的整份克隆**。洞以外仍显示旧页面（所以旧页是「被推走」而不是凭空消失），洞以里就是已经渲染好的新页面。

两段串行的写法（先铺一层面板盖住，再让页面从按钮扩散）会有两个问题：几何基准不同、各自走时，且强 ease-out 的前 130ms 就走完 90% 行程 —— 观感是「框唰地铺满 → 停一拍 → 页面才慢慢长」，中间还有一次断点。本实现共用同一组关键帧，天然同步。

## 接入（原生）

```js
import { reveal, conceal, captureSnapshot, cancel } from "./frame-reveal";

const app = document.getElementById("app");
let snap = null;

// 前进：点在主页的入口按钮上
app.addEventListener("click", (e) => {
  const btn = e.target.closest(".menu-btn[data-go]");
  if (!btn) return;
  const go = btn.getAttribute("data-go");

  if (goto(go) === "same") return;          // 已经在这一页，别拦
  e.preventDefault();
  e.stopPropagation();

  reveal({
    source: btn,
    shell: app,
    navigate: () => { location.hash = go; }, // 换页动作
  });
}, true);

// 返回：导航前抓快照，导航后倒放
app.addEventListener("click", (e) => {
  if (e.target.closest(".back")) snap = captureSnapshot(app);   // 只抓，不拦导航
}, true);

window.addEventListener("hashchange", () => {
  if (!snap) return;
  const target = app.querySelector('.menu-btn[data-go="#simulate"]');
  if (!target) return;
  conceal({ target, shell: app, snapshot: snap });
  snap = null;
});
```

`reveal()` 返回 Promise，动画结束（或被 `cancel()`）时 resolve；返回 `false` 表示没有播放（`prefers-reduced-motion`、壳尺寸为零、已有动画在跑）。

## 接入（React）

```tsx
const fr = useFrameReveal();

const open = (e: React.MouseEvent<HTMLButtonElement>) =>
  fr.reveal(e.currentTarget, () => setView("detail"));

const back = (e: React.MouseEvent<HTMLButtonElement>) => {
  fr.capture();                                   // 先抓快照
  setView("home");                                // 再换页
  requestAnimationFrame(() => fr.conceal(e.currentTarget));
};
```

`frame-reveal` **不需要** `flushSync`（`useSharedMove` 需要）。它的时序是「量起点 → 触发换页 → 等壳的子节点变化 → 开播」，等待由 `MutationObserver` 承担，React 的异步渲染反而更契合。

## 参数

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `source` / `target` | — | 起点按钮 / 回收目标按钮 |
| `shell` | — | 终点壳，通常是应用根容器 |
| `navigate` | — | 换页动作；不传表示同文档内已换好 DOM，立刻开播 |
| `isReady` | 观察子节点变化 | 自定义「新内容已就位」判定 |
| `patchTimeout` | `240` | 等新内容的最长毫秒，超时照常开播 |
| `shouldPlay` | — | 开播前最终检查，返回 `false` 则放弃 |
| `duration` | `480` | 单段时长 |
| `easing` | `cubic-bezier(.25,.1,.25,1)` | ≈ ease，起步柔、不头重脚轻 |
| `tail` | `60` | 收尾余量，等过渡真正走完再拆层 |
| `fade` | `130` | 倒放末段淡出时长 |
| `line` | `var(--line, …)` | 描边框颜色 |
| `zIndex` | `55` | 遮罩层级，描边框自动 +1 |
| `fallbackBg` | `#0c0e12` | 壳背景透明时的兜底底色 |

## 坑位

| # | 坑 | 原因 / 处理 |
| --- | --- | --- |
| 1 | 洞用 `inset()` 做不出来 | `inset()` 只能向里裁，保留中心；要「四周可见、中间留洞」必须 `polygon()` 外圈顺时针 + 内圈逆时针，靠 nonzero 缠绕挖空。代价是洞的四角是直角，由圆角描边盖住。 |
| 2 | 遮罩必须 `cloneNode(true)` 且**保留原 id** | 页面样式大量靠 `#app .xxx` 挂钩；去掉 id 就整页错版。重复 id 在文档里合法，`getElementById` 按文档序取第一个（真壳）。 |
| 3 | 遮罩要在换页**之后**挂进壳 | 换页会 `innerHTML=''`，提前挂会被清掉；但要在同一帧内挂好并落地起始态，中间不产生绘制 ⇒ 不闪。 |
| 4 | 不 `void offsetWidth` 就没有过渡 | 浏览器会把起始值与终值合并成一次样式变更。 |
| 5 | 壳背景透明时要补底色 | 横版布局常把底色/光晕画在 `body` 上、壳自身 `transparent`；遮罩透明则新页面从空隙透出。见 `paintShellBG`。 |
| 6 | 倒放必须**提前抓快照** | 正向起点长在旧页上（点击时能量），倒放终点长在新页上（换页后才有）；旧页却在换页瞬间被清掉。两个时刻正好相反。 |
| 7 | 倒放末段要淡出 | 收到按钮大小时遮罩仍是不透明一块，不淡会「啪」地消失。 |
| 8 | 祖先旋转时必须换算坐标 | `position:fixed` 的包含块会变成带 transform 的祖先（移动端常 `body: rotate(90deg)` 做横版），局部坐标被转 90°，直接用屏幕值会把框画到对角。见 `ancestorQuarter` / `localRect`。 |
| 9 | `cloneNode` 不带 `scrollTop` | 手动同步，否则遮罩里的旧页面会跳回顶部。 |
| 10 | `cloneNode` 不带 canvas 位图、video 播放态 | 壳里有 `<canvas>` / 正在播的 `<video>` 时，遮罩里会是一块空白。此类页面建议换图或跳过遮罩。 |
| 11 | 换页时机不能靠固定延时 | 同步渲染和异步取数差很多；用 `MutationObserver` 观察壳的子节点变化，再留 `patchTimeout` 兜底。 |
| 12 | `prefers-reduced-motion` / 修饰键 | 前者直接 `navigate()` 不播；中键、`Ctrl`、`Cmd`、`Shift` 点击一律不拦截，交给浏览器原生行为。 |

## 浏览器支持

`clip-path: polygon()` + CSS transition，无新 API 依赖：Chrome / Edge / Firefox / Safari 15+ / Android WebView / iOS WKWebView 全支持；Electron、Tauri(WebView2)、Capacitor 打包应用同样可用。

`prefers-reduced-motion: reduce` 时自动跳过动画、直接换页，调用方不用写兼容分支。

## 出处

提炼自 LOL 赛事模拟器 Web 端的 `sim-tween.js`（三套件共用），并去掉了路由、`data-go`、Capacitor 返回键等业务绑定。业务侧保留的独有逻辑（起点按钮 `data-start`、`window.SIM_START`）不属于本 mod。
