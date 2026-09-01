import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useFiwords } from "./hooks/useFiwords";
import { useTheme } from "./hooks/useTheme";
import { AppRail } from "./components/AppRail";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { TutorialDialog } from "./components/TutorialDialog";
import { SplashScreen } from "./components/SplashScreen";
import { TodayPage } from "./pages/TodayPage";
import { StudyPage } from "./pages/StudyPage";
import { WordbooksPage } from "./pages/WordbooksPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ChallengePage } from "./pages/ChallengePage";
import { StatsPage } from "./pages/StatsPage";
import { LookupPage } from "./pages/LookupPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { setLang } from "./lib/i18n";
import cet4 from "./assets/wordbooks/cet4-core.json";
import daily from "./assets/wordbooks/daily-core.json";
import primary from "./assets/wordbooks/primary.json";
import junior from "./assets/wordbooks/junior.json";
import senior from "./assets/wordbooks/senior.json";
import cet4Full from "./assets/wordbooks/cet4.json";
import cet6 from "./assets/wordbooks/cet6.json";
import advMath1 from "./assets/wordbooks/advanced-math-1.json";
import advMath2 from "./assets/wordbooks/advanced-math-2.json";

const SEEDS = [cet4, daily, primary, junior, senior, cet4Full, cet6, advMath1, advMath2];

function App() {
  const data = useFiwords(SEEDS);
  const { theme, toggleTheme } = useTheme(data.settings?.themeTransition ?? true);
  const loc = useLocation();
  const [showTutorial, setShowTutorial] = useState(false);
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    if (data.loading) return;
    if (localStorage.getItem("tutorial.v1")) return;
    if (data.progress.length > 0 || data.checkins.length > 0) {
      localStorage.setItem("tutorial.v1", "1");
      return;
    }
    setShowTutorial(true);
    localStorage.setItem("tutorial.v1", "1");
  }, [data.loading, data.progress.length, data.checkins.length]);

  useEffect(() => {
    if (data.settings?.language) setLang(data.settings.language);
  }, [data.settings?.language]);

  useEffect(() => {
    (window as any).__fiwordsCurrentBookId = data.currentStudyWordbook?.id ?? null;
  }, [data.currentStudyWordbook?.id]);

  if (loc.pathname === "/lookup") {
    return <LookupPage data={data} />;
  }

  return (
    <ErrorBoundary key={loc.pathname}>
      <div className="app-shell">
        <AppRail theme={theme} onToggleTheme={toggleTheme} themePackId={data.settings?.themePackId} />
        <main className="app-main">
          <Routes>
            <Route path="/" element={<TodayPage data={data} />} />
            <Route path="/study" element={<StudyPage data={data} />} />
            <Route path="/challenge" element={<ChallengePage data={data} />} />
            <Route path="/challenge/:bookId" element={<ChallengePage data={data} />} />
            <Route path="/wordbooks" element={<WordbooksPage data={data} />} />
            <Route path="/stats" element={<StatsPage data={data} />} />
            <Route
              path="/settings"
              element={<SettingsPage data={data} theme={theme} onToggleTheme={toggleTheme} onShowTutorial={() => setShowTutorial(true)} />}
            />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <div id="kb-slot" />
        {showTutorial && <TutorialDialog onClose={() => setShowTutorial(false)} />}
        {!splashDone && data.settings?.splashEnabled !== false && (
          <SplashScreen onDone={() => setSplashDone(true)} />
        )}
      </div>
    </ErrorBoundary>
  );
}

export default App;
