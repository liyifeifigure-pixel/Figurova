import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import { APP_CONFIG } from "./config";
import "./index.css";

document.title = APP_CONFIG.name;

// PWA Service Worker（离线缓存）
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

// 滚动条自动隐藏：滚动时显示，停止滚动 500ms 后用 JS 动画淡出。
// 注：CSS transition 在 ::-webkit-scrollbar-thumb 上不生效，必须用 rAF 逐帧改 alpha。
let sbTimer: number | undefined;
let sbRaf = 0;

function sbSet(a: number) {
  document.documentElement.style.setProperty("--sb-thumb-alpha", a.toFixed(3));
}

function sbFadeOut() {
  let a = 1;
  const step = () => {
    a -= 0.06;
    if (a <= 0) {
      sbSet(0);
      return;
    }
    sbSet(a);
    sbRaf = requestAnimationFrame(step);
  };
  sbRaf = requestAnimationFrame(step);
}

window.addEventListener(
  "scroll",
  () => {
    cancelAnimationFrame(sbRaf);
    sbSet(1); // 滚动时立即显示
    if (sbTimer) window.clearTimeout(sbTimer);
    sbTimer = window.setTimeout(sbFadeOut, 500);
  },
  { capture: true, passive: true },
);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
