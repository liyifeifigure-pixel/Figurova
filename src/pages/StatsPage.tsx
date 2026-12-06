import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { pageGutter, sectionGap, IS_PORTRAIT } from "@/app/layout";
import { Card } from "@/ui/card";
import { Icon } from "@/ui/icon";
import { listCheckins } from "@/lib/storage/checkins";
import { progressMap } from "@/lib/storage/progress";
import { useWordbooks } from "@/stores/wordbooks";
import { wordKey, type Checkin } from "@/lib/types";
import {
  addDays,
  createWordState,
  summarize,
  todayStr,
  type SchedulerStats,
  type WordState,
} from "@/modules/scheduler/scheduler";
import { cn } from "@/lib/utils";

/** 格子边长与间隔：尺寸固定，靠「显示多少周」来适配容器宽度 */
const CELL = 12;
const GAP = 3;
const MIN_WEEKS = 4;
const MAX_WEEKS = 52;
/** 完成度色阶（0 为无记录） */
const LEVEL_OPACITY = [0, 0.22, 0.4, 0.62, 1];

/** 周一 = 0，周日 = 6 */
function weekdayIndex(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

/**
 * 一天的颜色档位：按「完成量 / 当天计划」取。
 * 旧记录没有计划字段，只要做过就给中间一档，不至于整张图是空的。
 */
function completionLevel(c: Checkin | undefined): number {
  if (!c || c.totalDone <= 0) return 0;
  const planned = (c.plannedNewIds?.length ?? 0) + (c.plannedReviewIds?.length ?? 0);
  if (!planned) return 3;
  const ratio = c.totalDone / planned;
  if (ratio < 0.34) return 1;
  if (ratio < 0.67) return 2;
  if (ratio < 1) return 3;
  return 4;
}

function computeStreak(byDate: Map<string, Checkin>, today: string): number {
  // 今天还没开始就从昨天往前数，否则每次早上打开都是 0 天
  let day = (byDate.get(today)?.totalDone ?? 0) > 0 ? today : addDays(today, -1);
  let n = 0;
  while ((byDate.get(day)?.totalDone ?? 0) > 0) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

function Metric({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="tabular text-h3 text-foreground">{value}</span>
      <span className="text-caption text-muted">{label}</span>
    </div>
  );
}

/**
 * 统计页：今日概览 + 打卡热力图。
 *
 * 概览只看当前词库（与今日打卡同一范围），热力图读全部打卡记录。
 * 颜色全部走主题变量，四套主题下都跟着变。
 */
export function StatsPage() {
  const [ready, setReady] = useState(false);
  const [stats, setStats] = useState<SchedulerStats | null>(null);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [bookName, setBookName] = useState<string | null>(null);
  /** 热力图可用宽度：量出来决定铺几周 */
  const [avail, setAvail] = useState(0);
  const heatRef = useRef<HTMLDivElement>(null);

  // 加载态没有这个节点，所以等 ready 之后再量；窗口变化跟着重算
  useLayoutEffect(() => {
    if (!ready) return;
    const el = heatRef.current;
    if (!el) return;
    setAvail(el.clientWidth);
    const ro = new ResizeObserver(() => setAvail(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const board = useWordbooks.getState();
      await board.init();
      const { wordbooks, settings } = useWordbooks.getState();

      // 与今日打卡一致：当前词库优先，没设就取第一本启用的
      const book =
        wordbooks.find((w) => w.id === settings.currentWordbookId) ??
        wordbooks.find((w) => settings.enabledWordbookIds.includes(w.id)) ??
        null;

      const [progress, list] = await Promise.all([progressMap(), listCheckins()]);
      if (!alive) return;

      if (book) {
        const seen = new Set<string>();
        const states: WordState[] = [];
        for (const e of book.entries) {
          const k = wordKey(e.word);
          if (!k || seen.has(k)) continue;
          seen.add(k);
          const p = progress.get(k);
          states.push(p ? { ...p.state, id: k } : createWordState(k));
        }
        setStats(summarize(states, todayStr()));
        setBookName(book.name);
      }
      setCheckins(list);
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const today = todayStr();

  const { weeks, byDate, streak } = useMemo(() => {
    const map = new Map(checkins.map((c) => [c.date, c]));
    // 一格占 CELL + GAP；宽度不够就少铺几周，宽了最多铺满一年
    const columns =
      avail > 0
        ? Math.max(MIN_WEEKS, Math.min(MAX_WEEKS, Math.floor((avail + GAP) / (CELL + GAP))))
        : 12;

    // 从 N 周前那个周一铺到今天，列与列之间对齐同一个星期
    const rawStart = addDays(today, -(columns * 7 - 1));
    const start = addDays(rawStart, -weekdayIndex(rawStart));

    const days: string[] = [];
    for (let d = start; d <= today; d = addDays(d, 1)) days.push(d);

    const cols: string[][] = [];
    for (let i = 0; i < days.length; i += 7) cols.push(days.slice(i, i + 7));

    return { weeks: cols, byDate: map, streak: computeStreak(map, today) };
  }, [checkins, today, avail]);

  if (!ready) {
    return (
      <Shell>
        <Card className="items-center gap-2 py-14 text-center">
          <Icon name="rotate" size={22} className="text-muted" />
          <p className="text-caption text-muted">正在统计…</p>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <Card density="compact" className="gap-3">
        <span className="truncate text-caption text-muted">{bookName ?? "还没有启用的词库"}</span>
        {stats ? (
          <div className={cn("grid gap-3", IS_PORTRAIT ? "grid-cols-3" : "grid-cols-5")}>
            <Metric value={stats.new} label="未学" />
            <Metric value={stats.learning} label="学习中" />
            <Metric value={stats.review} label="复习中" />
            <Metric value={stats.mastered} label="已掌握" />
            <Metric value={stats.due} label="今日到期" />
          </div>
        ) : null}
      </Card>

      <Card density="compact" className="flex-row flex-wrap items-center justify-between gap-4">
        {/* 宽度量出来后再决定铺几周，格子尺寸保持恒定 */}
        <div ref={heatRef} className="min-w-0 flex-1">
          <div className="flex" style={{ gap: GAP }}>
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col" style={{ gap: GAP }}>
                {week.map((d) => {
                  const c = byDate.get(d);
                  const level = completionLevel(c);
                  return (
                    <div
                      key={d}
                      title={`${d}　新 ${c?.newDone ?? 0} · 复习 ${c?.reviewDone ?? 0}`}
                      className="rounded-[3px]"
                      style={{
                        width: CELL,
                        height: CELL,
                        backgroundColor:
                          level === 0 ? "var(--color-surface-container)" : "var(--color-primary)",
                        opacity: level === 0 ? 1 : LEVEL_OPACITY[level],
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end">
          <span className="tabular text-h3 text-foreground">{streak}</span>
          <span className="text-caption text-muted">连续打卡</span>
        </div>
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className={cn("mx-auto flex w-full max-w-content flex-col", pageGutter, sectionGap)}>
      {children}
    </div>
  );
}
