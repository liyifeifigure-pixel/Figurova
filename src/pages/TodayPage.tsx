import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { FiwordsData } from "../hooks/useFiwords";
import { buildTodayQueue, previewPlan } from "../lib/scheduler";
import { computeStreak, summarize } from "../lib/study";
import { todayStr, formatHuman } from "../lib/date";
import { IconCheck, IconBooks } from "../components/Icons";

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
    return <div className="empty">加载中…</div>;
  }

  if (!activeWordbook) {
    return (
      <div className="page">
        <div className="empty">
          <IconBooks size={36} />
          <p>还没有选择词库</p>
          <button className="btn btn-primary" onClick={() => navigate("/wordbooks")}>
            去选词库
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
          <div className="page-title">今日打卡</div>
          <div className="muted">{formatHuman(today)} · 连续 {streak} 天</div>
        </div>
        <div className="stat-mini">
          <span>累计学习 {stats.totalReviews}</span>
          <span>正确率 {stats.accuracy}%</span>
        </div>
      </header>

      <section className="card hero">
        <div className="hero-row">
          <div className="stat">
            <div className="stat-num accent">{queue!.newCount}</div>
            <div className="stat-label">新词</div>
          </div>
          <div className="stat">
            <div className="stat-num accent">{queue!.reviewCount}</div>
            <div className="stat-label">复习</div>
          </div>
          <div className="stat">
            <div className="stat-num">{queue!.total}</div>
            <div className="stat-label">今日共</div>
          </div>
          <div className="stat">
            <div className="stat-num">{queue!.introducedCount}/{queue!.totalWords}</div>
            <div className="stat-label">已学</div>
          </div>
        </div>

        <div className="progress-bar">
          <div className="progress-fill" style={{ width: donePct + "%" }} />
        </div>
        <div className="muted small">
          {total === 0
            ? "今日任务已全部完成 🎉"
            : `今日已完成 ${todayDone} / ${total}`}
        </div>

        <button
          className="btn btn-primary btn-block"
          disabled={total === 0}
          onClick={() => navigate("/study")}
        >
          {total === 0 ? "明天再来" : todayDone > 0 ? "继续学习" : "开始学习"}
        </button>
      </section>

      {preview && preview.length > 1 && (
        <section className="card">
          <div className="card-title">未来排期预览</div>
          <div className="plan-list">
            {preview.map((d) => (
              <div className="plan-row" key={d.date}>
                <span className="plan-date">{formatHuman(d.date)}</span>
                <span className="plan-new">新 {d.newCount}</span>
                <span className="plan-review">旧 {d.reviewCount}</span>
                <span className="plan-total muted">共 {d.total}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-title">当前词库</div>
        <div className="row between">
          <div>
            <div className="strong">{activeWordbook.name}</div>
            <div className="muted small">{activeWordbook.entries.length} 词 · 每天 {settings!.newPerDay} 新</div>
          </div>
          <button className="btn btn-ghost" onClick={() => navigate("/wordbooks")}>
            切换
          </button>
        </div>
      </section>
    </div>
  );
}
