import { useSelectedBook } from "@/lib/wordbook/useSelectedBook";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Icon } from "@/ui/icon";
import { Input } from "@/ui/input";
import { challengePool, regroup } from "@/lib/challenge/quiz";
import { getChallengeGroups, saveChallengeGroups } from "@/lib/storage/challenge";
import { groupColumns, pageGutter } from "@/app/layout";
import { useWordbooks } from "@/stores/wordbooks";
import { wordKey, type ChallengeGroup } from "@/lib/types";
import { cn } from "@/lib/utils";

const MIN_SIZE = 5;
const MAX_SIZE = 1000;
const DEFAULT_SIZE = 50;
/** −/+ 每次调整的步长；要跳得远就直接在数字框里输入 */
const SIZE_STEP = 5;

function clampSize(raw: number | string): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return DEFAULT_SIZE;
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, n));
}

/** 换一批分组就换一个种子，分组结果因此每次都不同 */
function newSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

/**
 * 挑战首页：选词库 → 按每组 N 词随机切组 → 点一组进挑战。
 *
 * 分组结果落库（一本词库一条），所以「第 3 组」今天点进去和明天点进去是同一批词。
 * 已完成的分组会标绿，并且在下一次重切时被冻结 —— 做到一半改词数，
 * 做过的组不会被打散，只有剩下的词重新分。
 */
export function ChallengePage() {
  const navigate = useNavigate();

  const ready = useWordbooks((s) => s.ready);
  const wordbooks = useWordbooks((s) => s.catalog);
  const settings = useWordbooks((s) => s.settings);
  const init = useWordbooks((s) => s.init);
  const setChallengeGroupSize = useWordbooks((s) => s.setChallengeGroupSize);
  const setChallengeWordbookId = useWordbooks((s) => s.setChallengeWordbookId);

  const [size, setSize] = useState<number | null>(null);
  /** 输入框里正在编辑的文本；null 表示没在编辑，显示实际生效的组词数 */
  const [draft, setDraft] = useState<string | null>(null);
  const [groups, setGroups] = useState<ChallengeGroup[] | null>(null);
  const [busy, setBusy] = useState(false);
  /** 词库下拉是否展开 */
  const [pickOpen, setPickOpen] = useState(false);
  const pickRef = useRef<HTMLDivElement>(null);
  /** 已经生成过分组的「词库:词数」，用来吃掉重复触发 */
  const reqRef = useRef("");

  useEffect(() => {
    void init();
  }, [init]);

  const books = useMemo(
    () => wordbooks.filter((w) => w.playable),
    [wordbooks],
  );

  /**
   * 停留的词库：优先上次在挑战页选的那本，其次学习页的当前词库，
   * 都没命中（那本被删了或停用了）才退回第一本。
   */
  const activeId = useMemo(() => {
    const last = settings.challengeWordbookId;
    if (last && books.some((b) => b.id === last)) return last;
    const cur = settings.currentWordbookId;
    if (cur && books.some((b) => b.id === cur)) return cur;
    return books[0]?.id ?? "";
  }, [books, settings.challengeWordbookId, settings.currentWordbookId]);

  const { book: wb, error } = useSelectedBook(activeId);

  // 词库多了不能一排平铺：按「已启用 / 其他」分组，启用过的排在前面
  const bookGroups = useMemo(() => {
    const enabled = new Set(settings.enabledWordbookIds);
    return [
      { label: "已启用", list: books.filter((b) => enabled.has(b.id)) },
      { label: "其他", list: books.filter((b) => !enabled.has(b.id)) },
    ].filter((g) => g.list.length > 0);
  }, [books, settings.enabledWordbookIds]);

  // 点外面或按 Esc 收起下拉
  useEffect(() => {
    if (!pickOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!pickRef.current?.contains(e.target as Node)) setPickOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [pickOpen]);

  // size 为 null 表示还没手动调过，跟着全局设置走
  const groupSize = clampSize(size ?? settings.challengeGroupSize);

  useEffect(() => {
    if (!wb) {
      reqRef.current = "";
      setGroups(null);
      return;
    }

    // 同一个词库 + 同一个词数只生成一次：重复触发（StrictMode 会跑两遍）
    // 会绕过这里，否则两次生成各自写库，落库的那批和界面上的那批可能不是同一批
    const key = `${wb.id}:${groupSize}`;
    if (reqRef.current === key) return;
    reqRef.current = key;
    setGroups(null);

    void (async () => {
      const stored = await getChallengeGroups(wb.id);
      if (stored && stored.size === groupSize) {
        if (reqRef.current === key) setGroups(stored.groups);
        return;
      }

      const seed = newSeed();
      const pool = challengePool(wb.entries).map((e) => wordKey(e.word));
      const next = regroup(stored?.groups ?? [], pool, groupSize, seed);
      await saveChallengeGroups({
        wordbookId: wb.id,
        size: groupSize,
        seed,
        groups: next,
        createdAt: new Date().toISOString(),
      });
      if (reqRef.current === key) setGroups(next);
    })();
  }, [wb, groupSize]);

  const changeSize = (next: number) => {
    const n = clampSize(next);
    setSize(n);
    void setChallengeGroupSize(n);
  };

  const commitSize = () => {
    if (draft === null) return;
    const raw = draft.trim();
    setDraft(null);
    if (!raw) return;
    const n = clampSize(raw);
    if (n !== groupSize) changeSize(n);
  };

  /** −/+ 步进：先把未提交的草稿丢掉，否则显示值会跟实际生效值对不上 */
  const stepSize = (delta: number) => {
    setDraft(null);
    changeSize(groupSize + delta);
  };

  const regroupNow = async () => {
    if (!wb) return;
    setBusy(true);
    try {
      const seed = newSeed();
      const pool = challengePool(wb.entries).map((e) => wordKey(e.word));
      const next = regroup(groups ?? [], pool, groupSize, seed);
      await saveChallengeGroups({
        wordbookId: wb.id,
        size: groupSize,
        seed,
        groups: next,
        createdAt: new Date().toISOString(),
      });
      setGroups(next);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p>{error}</p>;
  if (!ready || (activeId && !wb)) {
    return (
      <Shell>
        <Card className="items-center gap-2 py-14 text-center">
          <Icon name="rotate" size={22} className="text-muted" />
          <p className="text-caption text-muted">正在读取本地词库…</p>
        </Card>
      </Shell>
    );
  }

  if (!books.length) {
    return (
      <Shell>
        <Card className="items-center gap-3 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted">
            <Icon name="challenge" size={28} />
          </span>
          <p className="text-h4">还没有可挑战的词库</p>
          <p className="max-w-prose text-caption text-muted">
            挑战按释义出题，需要一个带中文释义的词库。先导入或启用一本再来。
          </p>
          <Button className="mt-1" onClick={() => navigate("/library")}>
            <Icon name="library" size={18} />
            去词库看看
          </Button>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      {/* 词库选择：下拉，单行不随词库数量变高 */}
      <div ref={pickRef} className="relative">
        <Button
          variant="outline"
          className="max-w-full min-w-0 justify-start"
          aria-haspopup="listbox"
          aria-expanded={pickOpen}
          onClick={() => setPickOpen((o) => !o)}
        >
          <Icon name="library" size={16} className="shrink-0 text-muted" />
          <span className="min-w-0 truncate">{wb?.name ?? "选择词库"}</span>
          <span className="shrink-0 text-caption text-muted">{wb?.entries.length ?? 0}</span>
          <Icon
            name="chevronDown"
            size={14}
            className={cn(
              "shrink-0 text-muted transition-transform duration-fast",
              pickOpen && "rotate-180",
            )}
          />
        </Button>

        {pickOpen ? (
          <div
            role="listbox"
            className="absolute left-0 top-full z-20 mt-1 max-h-[60vh] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-md border border-outline bg-card p-1 shadow-3"
          >
            {bookGroups.map(({ label, list }) => (
              <div key={label} className="mb-1 last:mb-0">
                <p className="px-2 py-1 text-caption text-muted">{label}</p>
                {list.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    role="option"
                    aria-selected={b.id === activeId}
                    onClick={() => {
                      void setChallengeWordbookId(b.id);
                      setPickOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-body transition-colors duration-fast hover:bg-surface-container",
                      b.id === activeId ? "text-foreground" : "text-muted",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{b.name}</span>
                    <span className="shrink-0 text-caption text-muted">{b.count}</span>
                    {b.id === activeId ? (
                      <Icon name="check" size={14} className="shrink-0" />
                    ) : null}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <Card density="compact" className="gap-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-caption text-muted">每组词数</span>
          <Button
            variant="outline"
            size="sm"
            iconOnly
            aria-label="减少每组词数"
            disabled={groupSize <= MIN_SIZE}
            onClick={() => stepSize(-SIZE_STEP)}
          >
            <Icon name="minus" size={14} />
          </Button>
          <Input
            size="sm"
            type="text"
            inputMode="numeric"
            value={draft ?? String(groupSize)}
            wrapClassName="w-16 rounded-md"
            className="text-center text-body"
            aria-label="每组词数"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitSize}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              commitSize();
              e.currentTarget.blur();
            }}
          />
          <Button
            variant="outline"
            size="sm"
            iconOnly
            aria-label="增加每组词数"
            disabled={groupSize >= MAX_SIZE}
            onClick={() => stepSize(SIZE_STEP)}
          >
            <Icon name="plus" size={14} />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => void regroupNow()}
            disabled={busy || !groups}
          >
            <Icon name="shuffle" size={14} />
            重新分组
          </Button>
        </div>
      </Card>

      {groups ? (
        <div className={cn("grid gap-3", groupColumns)}>
          {groups.map((g, i) => (
            <button
              key={i}
              type="button"
              onClick={() => navigate(`/challenge/${wb?.id ?? ""}/${i}`)}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-md border px-3 py-4 transition-[background-color,filter] duration-fast",
                g.done
                  ? "border-success bg-success-container text-success hover:brightness-[0.97]"
                  : "border-outline bg-card text-foreground hover:bg-surface-container active:bg-surface-container-high",
              )}
            >
              <span className="flex items-center gap-1 text-body font-semibold">
                {g.done ? <Icon name="check" size={14} className="shrink-0" /> : null}
                第 {i + 1} 组
              </span>
              <span className={cn("text-caption", g.done ? "opacity-80" : "text-muted")}>
                {g.keys.length} 词
              </span>
            </button>
          ))}
        </div>
      ) : (
        <Card className="items-center gap-2 py-14 text-center">
          <Icon name="rotate" size={22} className="text-muted" />
          <p className="text-caption text-muted">正在分组…</p>
        </Card>
      )}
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
