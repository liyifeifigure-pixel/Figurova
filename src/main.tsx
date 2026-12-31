import { installDesktopCursor } from "./features/theme/cursors";
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/nunito";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/cursors.css";
import "./styles/splash.css";
import { applyAppearance, useThemeStore } from "./features/theme/store";
import { IS_PORTRAIT } from "./app/layout";
import App from "./App";

// 首帧之前就落地主题，避免深色用户看到一闪而过的白底
const bootTheme = useThemeStore.getState();
applyAppearance(bootTheme.pack, bootTheme.mode);
installDesktopCursor();

// 入口页只有中文，Nunito 的拉丁分片要到第一张英文卡才按 unicode-range 唤起；
// 字体一换字形宽度就变，卡片的字号自适应与整页缩放会跟着重算 —— 观感是英文跳一下。
// 启动时先把拉丁分片拉下来，打卡第一张卡就已是最终字形。
void document.fonts.load('400 26px "Nunito Variable"', "Aa");

const isTauri = "__TAURI_INTERNALS__" in window;

/**
 * 浏览器里预览竖版时，套一个 9:18 的手机框并居中。
 * 不套的话，竖版布局会被拉成一条宽横幅，看不出真实观感。
 * 原生窗口里（Tauri）窗口本身就是竖的，不加框。
 */
function PreviewFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full w-full items-center justify-center overflow-hidden bg-surface-container p-4">
      <div className="h-[min(100%,200vw)] min-w-0 aspect-[9/18] overflow-hidden rounded-lg border border-outline bg-background shadow-3">
        {children}
      </div>
    </div>
  );
}

const usePreviewFrame = !isTauri && IS_PORTRAIT;

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {usePreviewFrame ? (
      <PreviewFrame>
        <App />
      </PreviewFrame>
    ) : (
      <App />
    )}
  </React.StrictMode>,
);

// 原生窗口默认是隐藏的（见 src-tauri/src/lib.rs）：WebView2 在首帧前是一块白底，
// 先藏后显才能彻底避开白闪。这里不再自己数帧 —— 信号改由 App 在开屏首帧画完后发出
// （见 app/boot.ts），否则 React 首次提交稍慢就会先撤遮罩、后出开屏，看起来闪一下。