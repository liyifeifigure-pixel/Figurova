import { Routes, Route, Navigate } from "react-router-dom";
import { useFiwords } from "./hooks/useFiwords";
import { useTheme } from "./hooks/useTheme";
import { AppRail } from "./components/AppRail";
import { TodayPage } from "./pages/TodayPage";
import { StudyPage } from "./pages/StudyPage";
import { WordbooksPage } from "./pages/WordbooksPage";
import { SettingsPage } from "./pages/SettingsPage";
import cet4 from "./assets/wordbooks/cet4-core.json";
import daily from "./assets/wordbooks/daily-core.json";

// 内置词库（首次运行写入 IndexedDB）
const SEEDS = [cet4, daily];

function App() {
  const data = useFiwords(SEEDS);
  const { theme, toggleTheme } = useTheme(data.settings?.themeTransition ?? true);

  return (
    <div className="app-shell">
      <AppRail theme={theme} onToggleTheme={toggleTheme} />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<TodayPage data={data} />} />
          <Route path="/study" element={<StudyPage data={data} />} />
          <Route path="/wordbooks" element={<WordbooksPage data={data} />} />
          <Route
            path="/settings"
            element={<SettingsPage data={data} theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
