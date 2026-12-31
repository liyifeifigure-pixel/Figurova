import { invoke } from "@tauri-apps/api/core";

let bootReported = false;

/**
 * 交接信号：通知 Android 撤掉系统启动画面，并把桌面端默认隐藏的窗口显示出来。
 *
 * 调用点只有一处 —— SplashScreen 在雪糕图片 decode() 完成、并且隔了一帧之后
 * （见 app/SplashScreen.tsx）。早于这个时刻交接，撤启动画面时网页里的雪糕还没画出来，
 * 观感就是「雪糕出现 → 消失 → 再弹出」。
 *
 * 这里自己再包一层 rAF，调用方不必关心时机细节。
 */
export function markBootReady(): void {
  if (bootReported) return;
  bootReported = true;
  requestAnimationFrame(() => {
    (window as unknown as { __figurovaReady?: boolean }).__figurovaReady = true;
    if (!("__TAURI_INTERNALS__" in window)) return;
    void invoke("show_main_window").catch(() => {
      // 命令不可用时不管：Rust 侧还有 3 秒兜底显示
    });
  });
}
