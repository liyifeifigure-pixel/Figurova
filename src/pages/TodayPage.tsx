import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { FiwordsData } from "../hooks/useFiwords";
import { buildTodayQueue, previewPlan } from "../lib/scheduler";
import { computeStreak, summarize } from "../lib/study";
import { todayStr, formatHuman } from "../lib/date";
import { IconCheck, IconBooks } from "../components/Icons";
import { t } from "../lib/i18n";

interface Props {
  data: FiwordsData;
}

export function TodayPage({ data }: Props) {
  const navigate = useNavigate();
  const { settings, activeWordbook, progress, checkins, loading } = data;

  const today = todayStr();

  const queue = useMemo(() => {
    if (!activeWordbook || !settings) return null;
    return buildTodayQueue(activeWordbook, settings, progress, today);
  }, [activeWordbook, settings, progress, today]);

  const stats = useMemo(() => summarize(checkins), [checkins]);
  const streak = useMemo(() => computeStreak(checkins, today), [checkins, today]);

  const todayDone = checkins.find((c) => c.date === today)?.totalDone ?? 0;
  const preview = useMemo(() => {
    if (!activeWordbook || !settings) return null;
    return previewPlan(activeWordbook, settings, 7).days.filter((d) => d.total > 0).slice(0, 7);
  }, [activeWordbook, settings]);

  if (loading) {
    return <div className="empty">{t("common.loading")}</div>;
  }

  if (!activeWordbook) {
    return (
      <div className="page">
        <div className="empty">
          <IconBooks size={36} />
          <p>{t("today.noBook")}</p>
          <button className="btn btn-primary" onClick={() => navigate("/wordbooks")}>
            {t("today.goSelectBook")}
          </button>
        </div>
      </div>
    );
  }

  const total = queue!.total;
  const donePct = total ? Math.min(100, Math.round((todayDone / total) * 100)) : 100;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="page-title">{t("today.title")}</div>
          <div className="muted">{formatHuman(today)} · {t("today.streak", { n: streak })}</div>
        </div>
        <div className="stat-mini">
          <span>{t("today.cumulative", { n: stats.totalReviews })}</span>
          <span>{t("today.accuracy", { n: stats.accuracy })}</span>
        </div>
      </header>

      <section className="card hero">
        <div className="hero-row">
          <div className="stat">
            <div className="stat-num accent">{queue!.newCount}</div>
            <div className="stat-label">{t("today.new")}</div>
          </div>
          <div className="stat">
            <div className="stat-num accent">{queue!.reviewCount}</div>
            <div className="stat-label">{t("today.review")}</div>
          </div>
          <div className="stat">
            <div className="stat-num">{queue!.total}</div>
            <div className="stat-label">{t("today.total")}</div>
          </div>
          <div className="stat">
            <div className="stat-num">{queue!.introducedCount}/{queue!.totalWords}</div>
            <div className="stat-label">{t("today.learned")}</div>
          </div>
        </div>

        <div className="progress-bar">
          <div className="progress-fill" style={{ width: donePct + "%" }} />
        </div>
        <div className="muted small">
          {total === 0
            ? t("today.allDone")
            : t("today.doneCount", { done: todayDone, total })}
        </div>

        <button
          className="btn btn-primary btn-block"
          disabled={total === 0}
          onClick={() => navigate("/study")}
        >
          {total === 0 ? t("today.tomorrow") : todayDone > 0 ? t("today.continue") : t("today.start")}
        </button>
      </section>

      {preview && preview.length > 1 && (
        <section className="card">
          <div className="card-title">{t("today.planPreview")}</div>
          <div className="plan-list">
            {preview.map((d) => (
              <div className="plan-row" key={d.date}>
                <span className="plan-date">{formatHuman(d.date)}</span>
                <span className="plan-new">{t("today.planNew", { n: d.newCount })}</span>
                <span className="plan-review">{t("today.planReview", { n: d.reviewCount })}</span>
                <span className="plan-total muted">{t("today.planTotal", { n: d.total })}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-title">{t("today.currentBook")}</div>
        <div className="row between">
          <div>
            <div className="strong">{activeWordbook.name}</div>
            <div className="muted small">{t("today.bookMeta", { n: activeWordbook.entries.length, new: settings!.newPerDay })}</div>
          </div>
          <button className="btn btn-ghost" onClick={() => navigate("/wordbooks")}>
            {t("today.switch")}
          </button>
        </div>
      </section>
    </div>
  );
}
