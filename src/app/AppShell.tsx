import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Icon, type IconName } from "@/ui/icon";
import { NavList, NavRail, navItemVariants } from "@/ui/nav";
import { SoundToggle } from "@/features/sound/SoundToggle";
import { IS_PORTRAIT } from "@/app/layout";
import { TodayPage } from "@/pages/TodayPage";
import { todayStr } from "@/modules/scheduler/scheduler";
import { useUi } from "@/stores/ui";
import { useWordbooks } from "@/stores/wordbooks";
import { cn } from "@/lib/utils";

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: "/today", label: "今日", icon: "today" },
  { to: "/library", label: "词库", icon: "library" },
  { to: "/stats", label: "统计", icon: "stats" },
  { to: "/challenge", label: "挑战", icon: "challenge" },
  { to: "/settings", label: "设置", icon: "settings" },
];

function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex items-center justify-center rounded-md bg-primary font-extrabold text-primary-foreground",
        className,
      )}
    >
      F
    </span>
  );
}

/**
 * 品牌区。副标题（当前词库名一类）跟在品牌后面小一号显示，
 * 竖版横排跟在 Figurova 右侧，横版侧栏窄，另起一行。
 */
function Brand({ stacked = false, markClassName }: { stacked?: boolean; markClassName?: string }) {
  const hint = useUi((s) => s.headerHint);

  const brand = (
    <>
      <BrandMark className={cn("shrink-0", markClassName)} />
      <span className="shrink-0 text-h4">Figurova</span>
    </>
  );

  if (stacked) {
    return (
      <div className="flex min-w-0 flex-col gap-1 px-2 py-1">
        <div className="flex items-center gap-2">{brand}</div>
        {hint ? <span className="truncate text-caption text-muted">{hint}</span> : null}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      {brand}
      {hint ? (
        <>
          <span className="shrink-0 text-caption text-muted">·</span>
          <span className="min-w-0 truncate text-caption text-muted">{hint}</span>
        </>
      ) : null}
    </div>
  );
}

/**
 * 今日页常驻：切去别的页再回来保持原样 —— 入口已点开、阶段与当前词都不动，
 * 不重新加载队列。换了词库 / 启用组合 / 每日上限，或隔了天，key 变 → 重挂重载。
 * 这是应用内切换的内存级保持，与 localStorage 断点快照（退出软件再进）互不干扰。
 */
function TodayKeepAlive() {
  const { pathname } = useLocation();
  const active = pathname === "/today";
  const s = useWordbooks((st) => st.settings);
  const init = useWordbooks(st => st.init);
  const ready = useWordbooks(st => st.ready);
  const error = useWordbooks(st => st.error);
  useEffect(() => { void init(); }, [init]);
  if (!ready) return null;
  if (error) return active ? <p className="p-6">词库加载失败：{error}</p> : null;
  const scope = [
    todayStr(),
    s.currentWordbookId ?? "",
    s.enabledWordbookIds.join(","),
    s.newPerDay,
  ].join("|");

  return (
    <div className={active ? "h-full min-h-0" : "hidden"}>
      <TodayPage key={scope} />
    </div>
  );
}

/** 横版外壳：左侧竖排导航栏 */
function LandscapeShell() {
  return (
    <div className="app-shell">
      <NavRail>
        <Brand stacked markClassName="h-8 w-8 text-caption" />

        <NavList>
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => cn(navItemVariants({ active: isActive }))}
            >
              <Icon name={item.icon} size={20} className="shrink-0" />
              {item.label}
            </NavLink>
          ))}
        </NavList>

        <SoundToggle className="mt-auto" />
      </NavRail>

      <main className="scroll-area flex-1">
        <TodayKeepAlive />
        <PageOutlet />
      </main>
    </div>
  );
}

/**
 * 竖版外壳：顶部品牌条 + 底部标签栏。
 * 左侧栏在 460px 宽下会把正文挤到 350px 以内，所以导航挪到底部；
 * 主题按钮原本挂在侧栏底部，这里改挂顶部条右侧。
 * 「今日」是主入口，放在底栏正中间，用反色圆圈图标代替图标+文字，其余四项左右各二。
 */
function PortraitShell() {
  // NAV[0] 固定是「今日」，其余按原顺序左右平分。
  const center = NAV[0];
  const left = NAV.slice(1, 3);
  const right = NAV.slice(3);

  const renderTab = (item: (typeof NAV)[number]) => (
    <NavLink
      key={item.to}
      to={item.to}
      className={({ isActive }) =>
        cn(
          "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-2 no-underline transition-colors duration-fast",
          isActive ? "text-primary" : "text-muted hover:text-foreground",
        )
      }
    >
      <Icon name={item.icon} size={22} className="shrink-0" />
      <span className="text-caption">{item.label}</span>
    </NavLink>
  );

  return (
    <div className="app-shell flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-outline bg-sidebar px-4 py-2.5">
        <Brand markClassName="h-7 w-7 text-caption" />
        <SoundToggle className="ml-auto shrink-0" />
      </header>

      <main className="scroll-area flex-1">
        <TodayKeepAlive />
        <PageOutlet />
      </main>

      <nav className="flex shrink-0 items-stretch border-t border-outline bg-sidebar">
        {left.map(renderTab)}

        {/* 今日：去掉文字，只留一个反色圆圈图标，居中落在栏内，不凸出 */}
        <NavLink
          to={center.to}
          className="flex min-w-0 flex-1 flex-col items-center justify-center no-underline"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-3 transition-transform duration-fast active:scale-95">
            <Icon name={center.icon} size={24} className="shrink-0" />
          </span>
        </NavLink>

        {right.map(renderTab)}
      </nav>
    </div>
  );
}

function PageOutlet() {
  const { pathname } = useLocation();
  const needsBooks = /^\/(library|challenge)\/?$/i.test(pathname);
  const ready = useWordbooks(s => s.libraryReady);
  const load = useWordbooks(s => s.loadLibrary);
  const [error, setError] = useState("");
  useEffect(() => {
    if (needsBooks && !ready) void load().catch(e => setError(String(e)));
  }, [needsBooks, ready, load]);
  const loading = <p className="p-6 text-center text-caption text-muted">正在加载…</p>;
  if (needsBooks && !ready) return error
    ? <button onClick={() => window.location.reload()}>{error}，点击重试</button>
    : loading;
  return <Suspense fallback={loading}><Outlet /></Suspense>;
}

export function AppShell() {
  return IS_PORTRAIT ? <PortraitShell /> : <LandscapeShell />;
}
