import { useMemo, useState } from "react";
import type { FiwordsData } from "../hooks/useFiwords";
import { todayStr } from "../lib/date";
import { t } from "../lib/i18n";
import type { WordStatus } from "../lib/srs/types";

interface Props {
  data: FiwordsData;
}

const STATUS_KEY: Record<WordStatus, string> = {
  new: "stats.status.new",
  learning: "stats.status.learning",
  review: "stats.status.review",
  mastered: "stats.status.mastered",
};

const STATUS_COLOR: Record<WordStatus, string> = {
  new: "#86909c",
  learning: "#0052d9",
  review: "#ed7b2f",
  mastered: "#00a870",
};

const TW = 560;
const TH = 150;

export function StatsPage({ data }: Props) {
  const { progress, checkins, activeWordbooks, wordbooks } = data;
  const [filterId, setFilterId] = useState("");

  const bookIdsWithProgress = new Set(progress.map((p) => p.wordbookId));
  const filterableBooks = wordbooks.filter((wb) => bookIdsWithProgress.has(wb.id) || activeWordbooks.some((a) => a.id === wb.id));

  const filteredProgress = filterId
    ? progress.filter((p) => p.wordbookId === filterId)
    : progress;

  const selectedBooks = filterId
    ? wordbooks.filter((wb) => wb.id === filterId)
    : activeWordbooks;

  const total = selectedBooks.reduce((sum, wb) => sum + wb.entries.length, 0);
  const learned = filteredProgress.length;
  const mastered = filteredProgress.filter((p) => p.state.status === "mastered").length;
  const statusCount: Record<WordStatus, number> = { new: 0, learning: 0, review: 0, mastered: 0 };
  for (const p of filteredProgress) statusCount[p.state.status] = (statusCount[p.state.status] ?? 0) + 1;

  const today = todayStr();
  const todayCheckin = checkins.find((c) => c.date === today);
  const days = checkins.length;

  const sorted = [...checkins].sort((a, b) => (a.date < b.date ? -1 : 1));
  const recent = sorted.slice(-14);
  const trend = recent.map((c) => ({
    date: c.date,
    rate: c.totalDone > 0 ? Math.round((c.correctCount / c.totalDone) * 100) : 0,
    total: c.totalDone,
  }));

  const heat = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of checkins) map.set(c.date, c.totalDone);
    const arr: { date: string; count: number }[] = [];
    const base = new Date();
    for (let i = 0; i <= 83; i++) {
      const dt = new Date(base);
      dt.setDate(base.getDate() - i);
      const key = dt.toISOString().slice(0, 10);
      arr.push({ date: key, count: map.get(key) ?? 0 });
    }
    return arr;
  }, [checkins]);

  const n = trend.length;
  const points = trend
    .map((p, i) => {
      const x = n > 1 ? (i / (n - 1)) * TW : TW / 2;
      const y = TH - (p.rate / 100) * TH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="page stats-page">
      <header className="page-head">
        <div className="page-title">{t("stats.title")}</div>
      </header>

      {/* 词库筛选 */}
      <div>
        <select
          className="select"
          value={filterId}
          onChange={(e) => setFilterId(e.target.value)}
          style={{ fontSize: 13, padding: "6px 10px", border: "1px solid rgb(var(--color-border))", borderRadius: 8, background: "rgb(var(--color-card))", color: "rgb(var(--color-foreground))" }}
        >
          <option value="">全部在学词库</option>
          {filterableBooks.map((wb) => (
            <option key={wb.id} value={wb.id}>{wb.name} ({wb.entries.length} 词)</option>
          ))}
        </select>
      </div>

      <div className="stats-cards">
        <div className="stat-card">
          <div className="stat-num">{total}</div>
          <div className="stat-label">{t("stats.totalWords")}</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{learned}</div>
          <div className="stat-label">{t("stats.learned")}</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{mastered}</div>
          <div className="stat-label">{t("stats.mastered")}</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{days}</div>
          <div className="stat-label">{t("stats.days")}</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{todayCheckin?.totalDone ?? 0}</div>
          <div className="stat-label">{t("stats.today")}</div>
        </div>
      </div>

      <section className="card">
        <div className="card-title">{t("stats.distribution")}</div>
        <div className="dist">
          {(Object.keys(statusCount) as WordStatus[]).map((s) => {
            const cnt = statusCount[s];
            return (
              <div className="dist-item" key={s}>
                <div className="flex-row" style={{ gap: 8 }}>
                  <span style={{ width: 10, height: 10, borderRadius: "50%", background: STATUS_COLOR[s], flex: "none" }} />
                  <div className="dist-bar-wrap" style={{ flex: 1, height: 16, background: "rgb(var(--color-muted))", borderRadius: 4 }}>
                    <div style={{ width: `${total ? (cnt / total) * 100 : 0}%`, height: "100%", background: STATUS_COLOR[s], borderRadius: 4, transition: "width .3s" }} />
                  </div>
                </div>
                <span className="dist-cnt">{cnt}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 正确率趋势（近14天） */}
      <section className="card">
        <div className="card-title">{t("stats.trend")}</div>
        <svg viewBox={`0 0 ${TW} ${TH}`} style={{ width: "100%", maxWidth: TW }}>
          <polyline points={points} fill="none" stroke="#0052d9" strokeWidth="2" />
          {trend.map((p, i) => {
            const x = n > 1 ? (i / (n - 1)) * TW : TW / 2;
            const y = TH - (p.rate / 100) * TH;
            return <circle key={i} cx={x} cy={y} r="3" fill="#0052d9" />;
          })}
        </svg>
      </section>

      {/* 学习热力图（近12周） */}
      <section className="card">
        <div className="card-title">{t("stats.heatmap")}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
          {heat.map((h) => {
            let bg = "rgb(var(--color-muted))";
            if (h.count > 0) bg = `rgb(var(--color-accent) / ${Math.min(1, h.count / 40)})`;
            if (h.count >= 20) bg = "rgb(var(--color-accent) / 0.6)";
            if (h.count >= 40) bg = "rgb(var(--color-accent) / 0.85)";
            return (
              <div
                key={h.date}
                title={`${h.date}: ${h.count}`}
                style={{ width: 12, height: 12, borderRadius: 2, background: bg }}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}
