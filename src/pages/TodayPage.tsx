import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Icon } from "@/ui/icon";
import { useStudy } from "@/stores/study";
import { useWordbooks } from "@/stores/wordbooks";
import { pageGutter } from "@/app/layout";
import { useStudyFlow } from "@/features/study/useStudyFlow";
import { useFrameReveal } from "@/modules/frame-reveal";
import { cn } from "@/lib/utils";
import { PickStage } from "./study/PickStage";
import { TypeStage } from "./study/TypeStage";
import { SpellStage } from "./study/SpellStage";
import { ReviewStage } from "./study/ReviewStage";

export function TodayPage() {
  const navigate = useNavigate();
  const ready = useStudy(s => s.ready);
  const error = useStudy(s => s.error);
  const init = useStudy(s => s.init);
  const booksReady = useWordbooks(s => s.ready);
  const enabledCount = useWordbooks(s => s.settings.enabledWordbookIds.length);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    void init().finally(() => {
      if (alive) setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [init]);

  if (!booksReady || !ready || !loaded) {
    return (
      <Shell>
        <Card className="items-center gap-2 py-14 text-center">
          <Icon name="rotate" size={22} className="text-muted" />
          <p className="text-caption text-muted">正在准备今日队列…</p>
        </Card>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell>
        <Card className="items-center gap-3 py-14 text-center">
          <Icon name="alert" size={24} className="text-muted" />
          <p className="text-caption text-muted">加载失败：{error}</p>
          <Button variant="outline" onClick={() => void init()}>
            重试
          </Button>
        </Card>
      </Shell>
    );
  }

  // 没选词库：提示并引导去词库
  if (enabledCount === 0) {
    return (
      <Shell>
        <Card className="items-center gap-3 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted">
            <Icon name="library" size={28} />
          </span>
          <p className="text-h4">还没有在学的词库</p>
          <p className="max-w-prose text-caption text-muted">
            先到词库页选一本「加入学习」，今天的新词和到期复习就会出现在这里。
          </p>
          <Button className="mt-1" onClick={() => navigate("/library")}>
            <Icon name="library" size={18} />
            去词库选一本
          </Button>
        </Card>
      </Shell>
    );
  }

  return <StudySessionPage />;
}

// 仅在队列加载成功后挂载。切换词库时外层 TodayPage 的 key 会更新。
function StudySessionPage() {
  const [started, setStarted] = useState(false);
  const {
    stage, newItems, reviewItems, percent, pickQueue, pickRound, batchKeys, batch,
    retryKey, retryItems, typeIndex, spellIndex, reviewIndex,
    onPickCursor, onTypeCursor, onSpellCursor, onReviewCursor,
    finishPick, finishType, finishSpell, finishReview, onPass, onFail, onResult,
  } = useStudyFlow();
  // 开始按钮 → 按钮框扩大成整页的进场转场（只进不出）
  // 壳用整窗 #root：遮罩是完整旧页面（含侧栏与底色），洞外不会露出空白
  // 描边透明：保留框的几何边界，但不画那圈线
  const fr = useFrameReveal({
    shell: () => document.getElementById("root"),
    line: "transparent",
  });

  // 队列清空：打卡完成
  if (stage === "done") return <Completion />;

  // 入口：默认主页先停在这里，点「开始」才进选项
  if (!started) {
    const counts = [
      newItems.length ? `新词 ${newItems.length}` : "",
      reviewItems.length ? `复习 ${reviewItems.length}` : "",
    ].filter(Boolean);

    return (
      <div className="flex h-full min-h-0 flex-col">
        <div
          className={cn(
            "mx-auto flex w-full max-w-content flex-1 flex-col items-center justify-center gap-5",
            pageGutter,
          )}
        >
          <button
            type="button"
            onClick={(e) => void fr.reveal(e.currentTarget, () => setStarted(true))}
            className="flex h-44 w-44 items-center justify-center rounded-full bg-primary text-h2 text-primary-foreground shadow-3 transition-transform duration-fast hover:scale-[1.02] active:scale-95"
          >
            开始
          </button>
          <p className="text-caption text-muted">{counts.join(" · ")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className={cn("mx-auto w-full max-w-content shrink-0", pageGutter, "pb-0")}>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-base"
            style={{ width: `${percent}%` }}
          />
        </div>
      </header>

      <div className="min-h-0 flex-1">
        {stage === "pick" && (
          <PickStage
            items={newItems}
            initialQueue={pickQueue}
            initialRound={pickRound}
            onCursor={onPickCursor}
            onDone={finishPick}
          />
        )}

        {stage === "type" && (
          <TypeStage
            key={retryKey || batchKeys.join("|")}
            items={retryKey ? retryItems : batch}
            initialIndex={retryKey ? 0 : typeIndex}
            onCursor={onTypeCursor}
            onDone={finishType}
            onTest={retryKey ? finishType : undefined}
          />
        )}

        {stage === "spell" && (
          <SpellStage
            key={batchKeys.join("|")}
            items={batch}
            initialIndex={spellIndex}
            onCursor={onSpellCursor}
            onPass={onPass}
            onFail={onFail}
            onDone={finishSpell}
          />
        )}

        {stage === "review" && (
          <ReviewStage
            items={reviewItems}
            initialIndex={reviewIndex}
            onCursor={onReviewCursor}
            onResult={onResult}
            onDone={finishReview}
          />
        )}
      </div>
    </div>
  );
}

function Completion() {
  const navigate = useNavigate();
  const checkin = useStudy(s => s.checkin);
  const idle = checkin.totalDone === 0;
  return (
    <Shell>
      <Card className="items-center gap-3 py-16 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted">
          <Icon name={idle ? "clock" : "check"} size={28} />
        </span>
        <p className="text-h4">{idle ? "今天没有需要学的词" : "今日打卡完成"}</p>
        <p className="max-w-prose text-caption text-muted">
          {idle
            ? "已到期的复习都清完了，新词也全部学过。明天再来吧。"
            : "今天的队列已经清空，明天会有新的复习到期。"}
        </p>
        {idle ? null : (
          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <Stat label="新学" value={`${checkin.newDone}`} />
            <Stat label="复习" value={`${checkin.reviewDone}`} />
          </div>
        )}
        <Button className="mt-1" variant="outline" onClick={() => navigate("/library")}>
          去看词库
        </Button>
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className={cn("mx-auto flex w-full max-w-content flex-col gap-6", pageGutter)}>
      {children}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex flex-col items-center gap-0.5">
      <span className="text-h3 text-foreground">{value}</span>
      <span className="text-caption text-muted">{label}</span>
    </span>
  );
}
