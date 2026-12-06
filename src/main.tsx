import React from "react";
import ReactDOM from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import "@fontsource-variable/nunito";
import "./styles/tokens.css";
import "./styles/base.css";
import { applyAppearance, useThemeStore } from "./features/theme/store";
import { IS_PORTRAIT } from "./app/layout";
import App from "./App";

// 首帧之前就落地主题，避免深色用户看到一闪而过的白底
const bootTheme = useThemeStore.getState();
applyAppearance(bootTheme.pack, bootTheme.mode);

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
// 先藏后显才能彻底避开白闪。等两帧确保已经画完，再通知 Rust 显示窗口。
function revealWindow(): void {
  if (!("__TAURI_INTERNALS__" in window)) return;
  void invoke("show_main_window").catch(() => {
    // 命令不可用时不管：Rust 侧还有 3 秒兜底显示
  });
}

requestAnimationFrame(() => requestAnimationFrame(revealWindow));