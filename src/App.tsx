import { lazy, useEffect, useState } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/app/AppShell";
import { SplashScreen } from "@/app/SplashScreen";
import { markBootReady } from "@/app/boot";
import { useWordbooks } from "@/stores/wordbooks";

const ChallengePage = lazy(() => import("@/pages/ChallengePage").then(m => ({ default: m.ChallengePage })));
const ChallengePlayPage = lazy(() => import("@/pages/ChallengePlayPage").then(m => ({ default: m.ChallengePlayPage })));
const LibraryPage = lazy(() => import("@/pages/LibraryPage").then(m => ({ default: m.LibraryPage })));
const SettingsPage = lazy(() => import("@/pages/SettingsPage").then(m => ({ default: m.SettingsPage })));
const StatsPage = lazy(() => import("@/pages/StatsPage").then(m => ({ default: m.StatsPage })));

export default function App() {
  const latinWeight = useWordbooks((s) => s.settings.fontWeightLatin);
  const cjkWeight = useWordbooks((s) => s.settings.fontWeightCjk);
  const [splashDone, setSplashDone] = useState(false);

  // 字重挂到根节点：单词卡词形读 latin，释义与选项读 cjk
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--font-weight-latin", String(latinWeight));
    root.style.setProperty("--font-weight-cjk", String(cjkWeight));
  }, [latinWeight, cjkWeight]);

  // 兜底：交接信号由 SplashScreen 在雪糕图片解码后发出（见 app/SplashScreen.tsx）；
  // 万一开屏组件没挂上，3 秒后也要把安卓遮罩 / 桌面窗口放出来，不能永远不显示。
  useEffect(() => {
    const timer = setTimeout(markBootReady, 3000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <HashRouter>
        <Routes>
          <Route element={<AppShell />}>
            {/* 今日页由 AppShell 里的 TodayKeepAlive 常驻渲染，这里只占住路由 */}
            <Route path="/today" element={null} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/challenge" element={<ChallengePage />} />
            <Route path="/challenge/:wordbookId/:groupIndex" element={<ChallengePlayPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/today" replace />} />
          </Route>
        </Routes>
      </HashRouter>

      {/* 开屏盖在路由之上；播完自己扩散退场，真实界面早已在下面渲染好 */}
      {splashDone ? null : <SplashScreen onDone={() => setSplashDone(true)} />}
    </>
  );
}