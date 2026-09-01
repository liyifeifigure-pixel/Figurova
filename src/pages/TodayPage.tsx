import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { FiwordsData } from "../hooks/useFiwords";
import type { Wordbook } from "../lib/types";
import { buildTodayQueue } from "../lib/scheduler";
import { computeStreak, summarize } from "../lib/study";
import { todayStr, formatHuman } from "../lib/date";
import { IconBooks } from "../components/Icons";
import { t } from "../lib/i18n";

interface Props {
  data: FiwordsData;
}

/** 单个词库的今日概览 */
function BookCard({
  wb, settings, progress, today, checkins, navigate, setCurrentBook,
}: {
  wb: Wordbook;
  settings: any;
  progress: any[];
  today: string;
  checkins: any[];
  navigate: (to: string) => void;
  setCurrentBook: (id: string) => void;
}) {
  const queue = useMemo(() => {
    if (!settings) return null;
    return buildTodayQueue(wb, settings, progress, today);
  }, [wb, settings, progress, today]);

  if (!queue || !settings) return null;
  const total = queue.total;
  const todayDoneRecord = checkins.find((c) => c.date === today);
  const todayDone = todayDoneRecord?.totalDone ?? 0;
  const donePct = total ? Math.min(100, Math.round((todayDone / total) * 100)) : 100;
  const learned = progress.filter((p) => p.wordbookId === wb.id).length;

  const startStudy = () => {
    setCurrentBook(wb.id);
    navigate("/study");
  };

  return (
    <div className="card wb-overview-card">
      <div className="card-title">{wb.name}</div>
      <div className="oa-row">
        <div className="oa-stat">
          <span className="oa-num">{queue.newCount}</span>
          <span className="oa-label">{t("today.new")}</span>
        </div>
        <div className="oa-stat">
          <span className="oa-num">{queue.reviewCount}</span>
          <span className="oa-label">{t("today.review")}</span>
        </div>
        <div className="oa-stat">
          <span className="oa-num">{learned}/{wb.entries.length}</span>
          <span className="oa-label">{t("today.learned")}</span>
        </div>
      </div>
      <div className="progress-bar" style={{ marginTop: 8 }}>
        <div className="progress-fill" style={{ width: donePct + "%" }} />
      </div>
      <div className="muted small" style={{ marginTop: 4 }}>
        {total === 0
          ? t("today.allDone")
          : t("today.doneCount", { done: todayDone, total })}
      </div>
      <button
        className="btn btn-primary btn-block"
        style={{ marginTop: 10 }}
        disabled={total === 0}
        onClick={startStudy}
      >
        {total === 0 ? t("today.tomorrow") : todayDone > 0 ? t("today.continue") : t("today.start")}
      </button>
    </div>
  );
}

export function TodayPage({ data }: Props) {
  const navigate = useNavigate();
  const { settings, activeWordbooks, currentStudyWordbook, setCurrentStudyWordbook, progress, checkins, wordbooks, loading } = data;

  const today = todayStr();

  const stats = useMemo(() => summarize(checkins), [checkins]);
  const streak = useMemo(() => computeStreak(checkins, today), [checkins, today]);

  // 今日总计
  const totalToday = useMemo(() => {
    let n = 0; let r = 0; let t = 0;
    for (const wb of activeWordbooks) {
      const q = buildTodayQueue(wb, settings!, progress, today);
      n += q.newCount;
      r += q.reviewCount;
      t += q.total;
    }
    return { newCount: n, reviewCount: r, total: t };
  }, [activeWordbooks, settings, progress, today]);

  if (loading) {
    return <div className="empty">{t("common.loading")}</div>;
  }

  if (activeWordbooks.length === 0) {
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

      {/* 汇总卡片 */}
      <section className="card hero">
        <div className="hero-row">
          <div className="stat">
            <div className="stat-num accent">{totalToday.newCount}</div>
            <div className="stat-label">{t("today.new")}</div>
          </div>
          <div className="stat">
            <div className="stat-num accent">{totalToday.reviewCount}</div>
            <div className="stat-label">{t("today.review")}</div>
          </div>
          <div className="stat">
            <div className="stat-num">{totalToday.total}</div>
            <div className="stat-label">{t("today.total")}</div>
          </div>
          <div className="stat">
            <div className="stat-num">{activeWordbooks.length}</div>
            <div className="stat-label">{t("today.booksCount")}</div>
          </div>
        </div>
      </section>

      {/* 每个词库的独立卡片 */}
      {activeWordbooks.map((wb) => (
        <BookCard
          key={wb.id}
          wb={wb}
          settings={settings}
          progress={progress}
          today={today}
          checkins={checkins}
          navigate={navigate}
          setCurrentBook={setCurrentStudyWordbook}
        />
      ))}
      <div style={{ marginTop: 12, textAlign: "center" }}>
        <button className="btn btn-ghost" onClick={() => navigate("/wordbooks")}>
          {t("today.switch")} · {t("today.manageBooks")}
        </button>
      </div>
    </div>
  );
}
