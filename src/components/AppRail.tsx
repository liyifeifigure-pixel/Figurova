import { Link, useLocation } from "react-router-dom";
import { APP_CONFIG } from "../config";
import { IconToday, IconBooks, IconSettings, IconSun, IconMoon, IconChallenge, IconSearch } from "./Icons";
import type { ThemeMode } from "../lib/types";
import type { ThemeOrigin } from "../hooks/useTheme";
import { t } from "../lib/i18n";
import { openLookup } from "../lib/lookup/store";

interface Props {
  theme: ThemeMode;
  onToggleTheme: (origin?: ThemeOrigin) => void;
}

export function AppRail({ theme, onToggleTheme }: Props) {
  const loc = useLocation();
  const nav = [
    { to: "/", label: t("nav.today"), Icon: IconToday },
    { to: "/wordbooks", label: t("nav.wordbooks"), Icon: IconBooks },
    { to: "/challenge", label: t("nav.challenge"), Icon: IconChallenge },
    { to: "/settings", label: t("nav.settings"), Icon: IconSettings },
  ];
  return (
    <nav className="app-rail">
      <div className="rail-logo" title={APP_CONFIG.name}>
        {APP_CONFIG.nameInitial}
      </div>
      {nav.map(({ to, label, Icon }) => {
        const active = loc.pathname === to || (to === "/challenge" && loc.pathname.startsWith("/challenge"));
        return (
          <Link key={to} to={to} className={"nav-btn" + (active ? " active" : "")}>
            <Icon />
            <span>{label}</span>
          </Link>
        );
      })}
      <div className="spacer" />
      <button
        className="nav-btn"
        onClick={() => openLookup()}
        title={t("nav.lookup")}
      >
        <IconSearch />
        <span>{t("nav.lookup")}</span>
      </button>
      <button
        className="nav-btn"
        onClick={(e) => onToggleTheme({ x: e.clientX, y: e.clientY })}
        title={t("nav.toggleTheme")}
      >
        {theme === "dark" ? <IconSun /> : <IconMoon />}
        <span>{theme === "dark" ? t("nav.light") : t("nav.dark")}</span>
      </button>
    </nav>
  );
}
