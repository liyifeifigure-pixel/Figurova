import { Link, useLocation } from "react-router-dom";
import { APP_CONFIG } from "../config";
import { IconToday, IconBooks, IconSettings, IconSun, IconMoon } from "./Icons";
import type { ThemeMode } from "../lib/types";
import type { ThemeOrigin } from "../hooks/useTheme";

interface Props {
  theme: ThemeMode;
  onToggleTheme: (origin?: ThemeOrigin) => void;
}

export function AppRail({ theme, onToggleTheme }: Props) {
  const loc = useLocation();
  const nav = [
    { to: "/", label: "今日", Icon: IconToday },
    { to: "/wordbooks", label: "词库", Icon: IconBooks },
    { to: "/settings", label: "设置", Icon: IconSettings },
  ];
  return (
    <nav className="app-rail">
      <div className="rail-logo" title={APP_CONFIG.name}>
        {APP_CONFIG.nameInitial}
      </div>
      {nav.map(({ to, label, Icon }) => {
        const active = loc.pathname === to;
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
        onClick={(e) => onToggleTheme({ x: e.clientX, y: e.clientY })}
        title="切换主题"
      >
        {theme === "dark" ? <IconSun /> : <IconMoon />}
        <span>{theme === "dark" ? "白" : "黑"}</span>
      </button>
    </nav>
  );
}
