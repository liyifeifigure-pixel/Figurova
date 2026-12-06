import { useEffect } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/app/AppShell";
import { ChallengePage } from "@/pages/ChallengePage";
import { ChallengePlayPage } from "@/pages/ChallengePlayPage";
import { LibraryPage } from "@/pages/LibraryPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { useWordbooks } from "@/stores/wordbooks";
import { StatsPage } from "@/pages/StatsPage";

export default function App() {
  const latinWeight = useWordbooks((s) => s.settings.fontWeightLatin);
  const cjkWeight = useWordbooks((s) => s.settings.fontWeightCjk);

  // 字重挂到根节点：单词卡词形读 latin，释义与选项读 cjk
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--font-weight-latin", String(latinWeight));
    root.style.setProperty("--font-weight-cjk", String(cjkWeight));
  }, [latinWeight, cjkWeight]);

  return (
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
  );
}