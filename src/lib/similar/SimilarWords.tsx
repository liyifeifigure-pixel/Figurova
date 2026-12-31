import { Icon } from "@/ui/icon";
import { cn } from "@/lib/utils";
import type { WordEntry } from "@/lib/types";
import { useSimilarEntries, type SimilarEntry } from "./index";

/** 释义只取第一段，形近词标签才不会被长释义撑开 */
function firstGloss(entry: WordEntry): string {
  const raw = entry.meaning ?? entry.detail ?? "";
  const head = raw.split(/[;；,，]/)[0]?.trim();
  return head || raw;
}

/**
 * 形近词标签组。没有结果时整块不渲染（边框、间距都不会留下空档）。
 * compact 用于长列表：只留图标不写「形近词」三个字，免得每行重复。
 */
export function SimilarChips({
  items,
  className,
  compact = false,
}: {
  items: SimilarEntry[];
  className?: string;
  compact?: boolean;
}) {
  if (!items.length) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", className)}>
      <span className="inline-flex items-center gap-1 text-caption text-muted">
        <Icon name="shuffle" size={12} />
        {compact ? null : "形近词"}
      </span>
      {items.map((s) => (
        <span
          key={s.word}
          className="inline-flex items-baseline gap-1 rounded-xs border border-outline px-1.5 py-0.5"
        >
          <span data-word className="text-caption font-semibold text-foreground">{s.word}</span>
          {s.entry ? <span className="text-caption text-muted">{firstGloss(s.entry)}</span> : null}
        </span>
      ))}
    </div>
  );
}

/** 单处使用（学习页词卡）：自带索引读取 */
export function SimilarWords({ word, className }: { word: string; className?: string }) {
  const items = useSimilarEntries(word);
  return <SimilarChips items={items} className={className} />;
}