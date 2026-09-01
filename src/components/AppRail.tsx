import { Link, useLocation, useNavigate } from "react-router-dom";
import { APP_CONFIG } from "../config";
import { IconToday, IconBooks, IconSettings, IconSun, IconMoon, IconChallenge, IconSearch, IconStats } from "./Icons";
import type { ThemeMode } from "../lib/types";
import type { ThemeOrigin } from "../hooks/useTheme";
import { t } from "../lib/i18n";
import { loadSession } from "../lib/session";
import logo from "../assets/logo.png";

interface Props {
  theme: ThemeMode;
  onToggleTheme: (origin?: ThemeOrigin) => void;
  themePackId?: string;
}

export function AppRail({ theme, onToggleTheme, themePackId }: Props) {
  const loc = useLocation();
  const navigate = useNavigate();

  const goToday = () => {
    // 有活跃会话时直接进入打卡页，否则去今日概览
    const wbId = window.__fiwordsCurrentBookId;
    if (wbId && loadSession(wbId)) {
      navigate("/study");
    } else {
      navigate("/");
    }
  };

  const navItems = [
    { to: "/", label: t("nav.today"), Icon: IconToday, onClick: goToday },
    { to: "/wordbooks", label: t("nav.wordbooks"), Icon: IconBooks, onClick: undefined },
    { to: "/challenge", label: t("nav.challenge"), Icon: IconChallenge, onClick: undefined },
    { to: "/stats", label: t("nav.stats"), Icon: IconStats, onClick: undefined },
    { to: "/settings", label: t("nav.settings"), Icon: IconSettings, onClick: undefined },
  ];

  // ── 桌面端侧栏 ──
  return (
    <>
      <nav className="app-rail desktop-rail">
        <div className="rail-logo" title={APP_CONFIG.name}>
          <img src={logo} alt="Figuro" />
        </div>
        {navItems.map(({ to, label, Icon, onClick }) => {
          const active = loc.pathname === to || (to === "/" && loc.pathname === "/study") || (to === "/challenge" && loc.pathname.startsWith("/challenge"));
          return onClick ? (
            <button key={to} onClick={onClick} className={"nav-btn" + (active ? " active" : "")}>
              <Icon />
              <span>{label}</span>
            </button>
          ) : (
            <Link key={to} to={to} className={"nav-btn" + (active ? " active" : "")}>
              <Icon />
              <span>{label}</span>
            </Link>
          );
        })}
        <div className="spacer" />
        <button className="nav-btn" onClick={() => window.fiwords?.openLookup()} title={t("nav.lookup")}>
          <IconSearch />
          <span>{t("nav.lookup")}</span>
        </button>
        {!themePackId && (
          <button className="nav-btn" onClick={(e) => onToggleTheme({ x: e.clientX, y: e.clientY })} title={t("nav.toggleTheme")}>
            {theme === "dark" ? <IconSun /> : <IconMoon />}
            <span>{theme === "dark" ? t("nav.light") : t("nav.dark")}</span>
          </button>
        )}
      </nav>

      {/* ── 移动端底部导航 ── */}
      <nav className="bottom-nav mobile-bottom">
        {navItems.map(({ to, label, Icon, onClick }) => {
          const active = loc.pathname === to || (to === "/" && loc.pathname === "/study") || (to === "/challenge" && loc.pathname.startsWith("/challenge"));
          return onClick ? (
            <button key={to} onClick={onClick} className={"bn-item" + (active ? " active" : "")}>
              <Icon />
              <span>{label}</span>
            </button>
          ) : (
            <Link key={to} to={to} className={"bn-item" + (active ? " active" : "")}>
              <Icon />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
