import { useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useFiwords } from "./hooks/useFiwords";
import { useTheme } from "./hooks/useTheme";
import { AppRail } from "./components/AppRail";
import { LookupWindow } from "./components/LookupWindow";
import { TodayPage } from "./pages/TodayPage";
import { StudyPage } from "./pages/StudyPage";
import { WordbooksPage } from "./pages/WordbooksPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ChallengePage } from "./pages/ChallengePage";
import { setLang } from "./lib/i18n";
import cet4 from "./assets/wordbooks/cet4-core.json";
import daily from "./assets/wordbooks/daily-core.json";

// 内置词库（首次运行写入 IndexedDB）
const SEEDS = [cet4, daily];

function App() {
  const data = useFiwords(SEEDS);
  const { theme, toggleTheme } = useTheme(data.settings?.themeTransition ?? true);

  // 同步语言到 i18n 模块（设置加载/切换时）
  useEffect(() => {
    if (data.settings?.language) setLang(data.settings.language);
  }, [data.settings?.language]);

  return (
    <div className="app-shell">
      <AppRail theme={theme} onToggleTheme={toggleTheme} />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<TodayPage data={data} />} />
          <Route path="/study" element={<StudyPage data={data} />} />
          <Route path="/challenge" element={<ChallengePage data={data} />} />
          <Route path="/challenge/:bookId" element={<ChallengePage data={data} />} />
          <Route path="/wordbooks" element={<WordbooksPage data={data} />} />
          <Route
            path="/settings"
            element={<SettingsPage data={data} theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <LookupWindow data={data} />
    </div>
  );
}

export default App;
