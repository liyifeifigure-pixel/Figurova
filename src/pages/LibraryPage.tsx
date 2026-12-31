import type { BookInfo } from "@/lib/storage/catalog";
import { useEffect, useMemo, useState } from "react";
import { Card, CardSubtitle, CardTitle } from "@/ui/card";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Tag } from "@/ui/tag";
import { Icon } from "@/ui/icon";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@/ui/modal";
import { saveTextFile } from "@/lib/fs-io";
import { pickTextFile } from "@/lib/file";
import { serializeWordbook } from "@/lib/wordbook/parse";
import { similarOf, similarEntries, useEntryIndex, useSimilarMap } from "@/lib/similar";
import { SimilarChips } from "@/lib/similar/SimilarWords";
import { schedulerConfigFrom, useWordbooks } from "@/stores/wordbooks";
import { pageGutter } from "@/app/layout";
import { estimatePhases } from "@/modules/scheduler/planner";
import type { StudyPlan } from "@/modules/scheduler/planner";
import type { Settings, WordEntry, Wordbook } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Notice {
  kind: "ok" | "err";
  text: string;
}

/** 词表弹窗一次最多渲染多少行，超出的靠搜索缩小范围 */
const LIST_RENDER_CAP = 300;

type LibraryFilter = "all" | "enabled" | "builtin" | "imported";

const FILTERS: { value: LibraryFilter; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "enabled", label: "学习中" },
  { value: "builtin", label: "内置" },
  { value: "imported", label: "导入" },
];

export function LibraryPage() {
  const ready = useWordbooks((s) => s.ready);
  const error = useWordbooks((s) => s.error);
  const seeding = useWordbooks((s) => s.seeding);
  const wordbooks = useWordbooks((s) => s.catalog);
  const settings = useWordbooks((s) => s.settings);
  const init = useWordbooks((s) => s.init);
  const importFromText = useWordbooks((s) => s.importFromText);
  const remove = useWordbooks((s) => s.remove);
  const setCurrent = useWordbooks((s) => s.setCurrent);
  const joinStudy = useWordbooks((s) => s.joinStudy);
  const leaveStudy = useWordbooks((s) => s.leaveStudy);
  const plans = useWordbooks((s) => s.plans);

  const [notice, setNotice] = useState<Notice | null>(null);
  const [importing, setImporting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BookInfo | null>(null);
  const [preview, setPreview] = useState<Wordbook | null>(null);
  const [joinTarget, setJoinTarget] = useState<BookInfo | null>(null);
  const [leaveTarget, setLeaveTarget] = useState<BookInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilter>("all");

  useEffect(() => {
    void init();
  }, [init]);

  const enabledIds = useMemo(
    () => new Set(settings.enabledWordbookIds),
    [settings.enabledWordbookIds],
  );

  const visible = useMemo(() => {
    const kw = query.trim().toLowerCase();
    return wordbooks.filter((wb) => {
      if (filter === "enabled" && !enabledIds.has(wb.id)) return false;
      if (filter === "builtin" && !wb.builtin) return false;
      if (filter === "imported" && wb.builtin) return false;
      if (!kw) return true;
      return (
        wb.name.toLowerCase().includes(kw) ||
        (wb.description ?? "").toLowerCase().includes(kw) ||
        (wb.author ?? "").toLowerCase().includes(kw)
      );
    });
  }, [wordbooks, enabledIds, filter, query]);

  const withBook = async (id: string, action: (book: Wordbook) => void | Promise<void>) => {
    try {
      await action(await useWordbooks.getState().loadBook(id));
    } catch (e) {
      setNotice({ kind: "err", text: String(e) });
    }
  };

  const onImport = async () => {
    setNotice(null);
    const picked = await pickTextFile();
    if (!picked) return;

    setImporting(true);
    try {
      await importFromText(picked.text, picked.name);
    } catch (err) {
      setNotice({
        kind: "err",
        text: `导入失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setImporting(false);
    }
  };

  const confirmDelete = async () => {
    const target = pendingDelete;
    setPendingDelete(null);
    if (!target) return;
    try {
      await remove(target.id);
    } catch (err) {
      setNotice({
        kind: "err",
        text: `删除失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const confirmJoin = async (highDays: number) => {
    const target = joinTarget;
    if (!target) return;
    setBusy(true);
    try {
      await joinStudy(target.id, highDays);
      setJoinTarget(null);
    } catch (err) {
      setNotice({
        kind: "err",
        text: `加入失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const confirmLeave = async (keepProgress: boolean) => {
    const target = leaveTarget;
    if (!target) return;
    setBusy(true);
    try {
      await leaveStudy(target.id, keepProgress);
      setLeaveTarget(null);
    } catch (err) {
      setNotice({
        kind: "err",
        text: `移出失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const filtering = query.trim().length > 0 || filter !== "all";

  return (
    <div className={cn("mx-auto flex w-full max-w-content flex-col gap-6", pageGutter)}>
      {!ready || filtering ? (
        <p className="text-caption text-muted">
          {ready
            ? `显示 ${visible.length} / ${wordbooks.length} 本`
            : seeding
              ? "正在写入内置词库…"
              : "正在读取本地词库…"}
        </p>
      ) : null}

      {ready && wordbooks.length ? (
        <div className="flex flex-wrap items-center gap-3">
          <Input
            size="sm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索词库名称、简介或作者…"
            wrapClassName="min-w-[220px] flex-1"
            leading={<Icon name="search" size={16} />}
            trailing={
              query ? (
                <button
                  type="button"
                  aria-label="清空搜索"
                  onClick={() => setQuery("")}
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-interactive-hover"
                >
                  <Icon name="close" size={14} />
                </button>
              ) : undefined
            }
          />
          <div className="flex shrink-0 items-center gap-1">
            {FILTERS.map((f) => (
              <Button
                key={f.value}
                size="sm"
                variant={filter === f.value ? "solid" : "ghost"}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
              </Button>
            ))}
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={onImport}
            disabled={importing || !ready}
          >
            {importing ? "导入中…" : "导入词库"}
          </Button>
        </div>
      ) : null}

      {notice ? (
        <div
          className={cn(
            "fig-rise flex items-start gap-2 rounded-md border border-outline px-4 py-3 text-caption",
            notice.kind === "err" ? "bg-error-container" : "bg-surface-container",
          )}
        >
          <Icon
            name={notice.kind === "err" ? "alert" : "check"}
            size={16}
            className="mt-0.5"
          />
          <span className="min-w-0 flex-1">{notice.text}</span>
          <button
            type="button"
            aria-label="关闭提示"
            onClick={() => setNotice(null)}
            className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted hover:bg-interactive-hover"
          >
            <Icon name="close" size={12} />
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="flex items-start gap-2 rounded-md border border-outline bg-error-container px-4 py-3 text-caption">
          <Icon name="alert" size={16} className="mt-0.5" />
          <span className="min-w-0 flex-1">
            内置词库加载失败：{error}。可以先用「导入词库」手动导入文件。
          </span>
        </div>
      ) : null}

      {!ready ? (
        <Card className="items-center gap-2 py-14 text-center">
          <Icon name="rotate" size={22} className="text-muted" />
          <p className="text-caption text-muted">
            {seeding ? "正在写入 11 本内置词库…" : "正在读取本地词库…"}
          </p>
        </Card>
      ) : visible.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
          {visible.map((wb) => (
            <WordbookCard
              key={wb.id}
              wb={wb}
              enabled={enabledIds.has(wb.id)}
              current={settings.currentWordbookId === wb.id}
              plan={plans[wb.id]}
              onJoin={() => setJoinTarget(wb)}
              onLeave={() => setLeaveTarget(wb)}
              onSetCurrent={() => void setCurrent(wb.id)}
              onPreview={() => void withBook(wb.id, setPreview)}
              onExport={() => void withBook(wb.id, async book => {
                const saved = await saveTextFile(wb.id + ".json", serializeWordbook(book));
                setNotice({ kind: "ok", text: saved ? "已保存：" + saved : "已取消保存" });
              })}
              onDelete={() => setPendingDelete(wb)}
            />
          ))}
        </div>
      ) : wordbooks.length ? (
        <Card className="items-center gap-3 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted">
            <Icon name="search" size={28} />
          </span>
          <p className="text-h4">没有匹配的词库</p>
          <p className="max-w-prose text-caption text-muted">
            换个关键词，或切回「全部」看看。
          </p>
          <Button
            className="mt-1"
            variant="outline"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
          >
            重置筛选
          </Button>
        </Card>
      ) : (
        <EmptyState onImport={onImport} />
      )}

      <Modal open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <ModalContent size="sm">
          <ModalHeader>
            <ModalTitle>删除词库</ModalTitle>
          </ModalHeader>
          <ModalBody>
            确定删除「{pendingDelete?.name}」吗？从它派生出来的学习进度会一并清除，且无法撤销。
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              取消
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()}>
              删除
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <ModalContent className="max-h-[80vh]">
          {preview ? <WordListPanel key={preview.id} wb={preview} /> : null}
        </ModalContent>
      </Modal>

      <Modal
        open={joinTarget !== null}
        onOpenChange={(open) => !open && !busy && setJoinTarget(null)}
      >
        <ModalContent>
          {joinTarget ? (
            <JoinStudyModal
              key={joinTarget.id}
              wb={joinTarget}
              settings={settings}
              busy={busy}
              onCancel={() => setJoinTarget(null)}
              onConfirm={(days) => void confirmJoin(days)}
            />
          ) : null}
        </ModalContent>
      </Modal>

      <Modal
        open={leaveTarget !== null}
        onOpenChange={(open) => !open && !busy && setLeaveTarget(null)}
      >
        <ModalContent size="sm">
          {leaveTarget ? (
            <LeaveStudyModal
              key={leaveTarget.id}
              wb={leaveTarget}
              busy={busy}
              onCancel={() => setLeaveTarget(null)}
              onConfirm={(keep) => void confirmLeave(keep)}
            />
          ) : null}
        </ModalContent>
      </Modal>
    </div>
  );
}

interface WordbookCardProps {
  wb: BookInfo;
  enabled: boolean;
  current: boolean;
  plan?: StudyPlan;
  onJoin: () => void;
  onLeave: () => void;
  onSetCurrent: () => void;
  onPreview: () => void;
  onExport: () => void;
  onDelete: () => void;
}

function WordbookCard({
  wb,
  enabled,
  current,
  plan,
  onJoin,
  onLeave,
  onSetCurrent,
  onPreview,
  onExport,
  onDelete,
}: WordbookCardProps) {
  return (
    <Card density="compact" className="gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <CardTitle>{wb.name}</CardTitle>
          {wb.author ? <CardSubtitle>{wb.author}</CardSubtitle> : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          {current ? (
            <Tag variant="solid">当前</Tag>
          ) : enabled ? (
            <Tag>学习中</Tag>
          ) : null}
          {wb.builtin ? <Tag variant="outline">内置</Tag> : null}
        </div>
      </div>

      <button
        type="button"
        onClick={onPreview}
        className="inline-flex items-center gap-1 self-start text-caption font-semibold text-foreground transition-colors duration-fast hover:text-muted"
      >
        <Icon name="eye" size={14} />
        查看全部 {wb.count} 词
      </button>

      {enabled && plan ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-sm bg-surface-container px-3 py-2 text-caption text-muted">
          <span className="inline-flex items-center gap-1">
            <Icon name="flame" size={14} />
            高强度 {plan.highDays} 天
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon name="clock" size={14} />
            低强度 {plan.lowDays} 天
          </span>
          <span className="text-foreground">共 {plan.totalDays} 天</span>
        </div>
      ) : null}

      <div className="mt-auto flex items-center gap-2 border-t border-outline pt-3">
        <Button size="sm" variant={enabled ? "outline" : "solid"} onClick={enabled ? onLeave : onJoin}>
          {enabled ? "移出学习" : "加入学习"}
        </Button>
        {enabled && !current ? (
          <Button size="sm" variant="ghost" onClick={onSetCurrent}>
            设为当前
          </Button>
        ) : null}
        <div className="ml-auto flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            title="导出词库"
            aria-label="导出词库"
            onClick={onExport}
          >
            <Icon name="download" size={16} />
          </Button>
          {wb.builtin ? null : (
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              title="删除词库"
              aria-label="删除词库"
              onClick={onDelete}
            >
              <Icon name="trash" size={16} />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

/** 词表弹窗：内部再带一层搜索，长词库也只渲染前 LIST_RENDER_CAP 行 */
function WordListPanel({ wb }: { wb: Wordbook }) {
  const [q, setQ] = useState("");
  const similarMap = useSimilarMap();
  const similarKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const entry of wb.entries) {
      for (const key of similarOf(similarMap, entry.word)) keys.add(key);
    }
    return keys;
  }, [similarMap, wb]);
  const entryIndex = useEntryIndex(similarKeys);

  const matched = useMemo(() => {
    const kw = q.trim().toLowerCase();
    if (!kw) return wb.entries;
    return wb.entries.filter(
      (e) =>
        e.word.toLowerCase().includes(kw) ||
        (e.meaning ?? "").toLowerCase().includes(kw),
    );
  }, [wb, q]);

  const shown = matched.slice(0, LIST_RENDER_CAP);

  return (
    <>
      <ModalHeader className="flex-col items-stretch gap-3 pr-12">
        <div className="flex items-center gap-2">
          <ModalTitle className="min-w-0 flex-1 truncate">{wb.name}</ModalTitle>
        </div>
        <Input
          size="sm"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="在本词库中搜索…"
          leading={<Icon name="search" size={16} />}
          trailing={
            q ? (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setQ("")}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-interactive-hover"
              >
                <Icon name="close" size={14} />
              </button>
            ) : undefined
          }
        />
      </ModalHeader>

      <div className="min-h-0 flex-1 overflow-y-auto px-4">
        {shown.length ? (
          <ul className="flex flex-col divide-y divide-outline">
            {shown.map((entry, i) => (
              <li key={`${entry.word}-${i}`} className="flex flex-col gap-0.5 py-2">
                <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                  <span data-word className="text-body font-semibold text-foreground">{entry.word}</span>
                  {entry.phonetic ? (
                    <span className="text-caption text-muted">{entry.phonetic}</span>
                  ) : null}
                </div>
                <p className="text-caption text-muted">{glossOf(entry)}</p>
                <SimilarChips
                  items={similarEntries(similarMap, entryIndex, entry.word)}
                  className="mt-0.5"
                  compact
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-caption text-muted">没有匹配的单词。</p>
        )}
      </div>

      <ModalFooter className="justify-between">
        <span className="text-caption text-muted">
          {q.trim()
            ? `匹配 ${matched.length} 词`
            : `共 ${wb.entries.length} 词`}
          {matched.length > LIST_RENDER_CAP ? ` · 仅显示前 ${LIST_RENDER_CAP} 条` : ""}
        </span>
      </ModalFooter>
    </>
  );
}

/** 卡片/列表里显示的一行释义 */
function glossOf(entry: WordEntry): string {
  if (entry.meaning) return entry.meaning;
  return entry.detail ?? "—";
}

/** 高强度天数的默认值 */
const DEFAULT_HIGH_DAYS = 30;

function clampDays(raw: string, max: number): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, Math.max(1, max));
}

/** 加入学习：选高强度天数，实时显示低强度与总天数，确认后生成日程表 */
function JoinStudyModal({
  wb,
  settings,
  busy,
  onCancel,
  onConfirm,
}: {
  wb: BookInfo;
  settings: Settings;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (highDays: number) => void;
}) {
  const [days, setDays] = useState(DEFAULT_HIGH_DAYS);

  const est = useMemo(
    () => estimatePhases(wb.count, days, schedulerConfigFrom(settings)),
    [wb.count, days, settings],
  );

  return (
    <>
      <ModalHeader>
        <ModalTitle>加入学习</ModalTitle>
      </ModalHeader>
      <ModalBody className="flex flex-col gap-4">
        <p className="text-caption text-muted">
          「{wb.name}」共 {wb.count} 词，已在其它词库里学过的词会自动跳过。
        </p>

        <div className="flex flex-col gap-2">
          <span className="text-caption font-semibold text-foreground">高强度阶段天数</span>
          <Input
            size="sm"
            type="number"
            min={1}
            max={Math.max(1, wb.count)}
            value={days}
            onChange={(e) => setDays(clampDays(e.target.value, wb.count))}
            trailing="天"
            wrapClassName="w-[140px]"
          />
          <p className="text-caption text-muted">集中引入新词，每天约 {est.newPerDay} 个新词。</p>
        </div>

        <div className="flex flex-col gap-2 rounded-md border border-outline bg-surface-container px-3 py-3">
          <SummaryRow label="高强度阶段" value={`${est.highDays} 天`} />
          <SummaryRow label="低强度阶段" value={`${est.lowDays} 天`} />
          <div className="border-t border-outline pt-2">
            <SummaryRow label="总计" value={`${est.totalDays} 天`} strong />
          </div>
        </div>

        <p className="text-caption text-muted">
          低强度阶段由记忆间隔模型推出：新词引入完后，仍按 1/3/7/14/30/60/120 天逐步复习，
          合计 {est.lowDays} 天。
        </p>
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          取消
        </Button>
        <Button onClick={() => onConfirm(est.highDays)} disabled={busy}>
          {busy ? "生成中…" : "生成日程并开始"}
        </Button>
      </ModalFooter>
    </>
  );
}

/** 移出学习：确认 + 是否保留进度 */
function LeaveStudyModal({
  wb,
  busy,
  onCancel,
  onConfirm,
}: {
  wb: BookInfo;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (keepProgress: boolean) => void;
}) {
  const [keep, setKeep] = useState(true);

  return (
    <>
      <ModalHeader>
        <ModalTitle>移出学习</ModalTitle>
      </ModalHeader>
      <ModalBody className="flex flex-col gap-4">
        <p>
          确定把「{wb.name}」移出学习吗？移出后不再为它安排新词与复习，已生成的日程表会被删除。
        </p>
        <button
          type="button"
          onClick={() => setKeep((v) => !v)}
          aria-pressed={keep}
          className="flex items-start gap-3 rounded-md border border-outline px-3 py-3 text-left transition-colors duration-fast hover:bg-surface-container"
        >
          <span
            className={cn(
              "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border",
              keep ? "border-primary bg-primary text-primary-foreground" : "border-outline",
            )}
          >
            {keep ? <Icon name="check" size={14} /> : null}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-body font-semibold text-foreground">保留学习进度</span>
            <span className="text-caption text-muted">
              勾选后，已学过的词仍然算学过；取消勾选会清除本词库派生出的全部进度，且无法撤销。
            </span>
          </span>
        </button>
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          取消
        </Button>
        <Button variant="danger" onClick={() => onConfirm(keep)} disabled={busy}>
          {busy ? "处理中…" : "移出学习"}
        </Button>
      </ModalFooter>
    </>
  );
}

function SummaryRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-caption text-muted">{label}</span>
      <span className={strong ? "text-body font-semibold text-foreground" : "text-caption text-foreground"}>
        {value}
      </span>
    </div>
  );
}

function EmptyState({ onImport }: { onImport: () => void }) {
  return (
    <Card className="items-center gap-3 py-14 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted">
        <Icon name="library" size={28} />
      </span>
      <p className="text-h4">还没有词库</p>
      <p className="max-w-prose text-caption text-muted">
        导入 JSON / CSV / TSV / TXT 词库文件即可开始。开放格式为
        {" { id, name, fields, words: [[...]] } "}。
      </p>
      <Button className="mt-1" onClick={onImport}>
        <Icon name="upload" size={18} />
        导入词库
      </Button>
    </Card>
  );
}
