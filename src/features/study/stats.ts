import { listCheckins } from "@/lib/storage/checkins";
import { listProgress } from "@/lib/storage/progress";
import { indexOfBook } from "@/lib/wordbook/entryIndex";
import type { Wordbook } from "@/lib/types";
import { summarize, type WordState } from "@/modules/scheduler/scheduler";

async function compute(book: Wordbook | null, date: string) {
  const [progress, list] = await Promise.all([book ? listProgress() : [], listCheckins()]);
  if (!book) return { stats: null, list };
  const index = indexOfBook(book);
  const states: WordState[] = [];
  for (const row of progress) {
    if (index.has(row.key)) states.push(row.state);
  }
  const stats = summarize(states, date);
  // 没有进度记录的词都属于未学，无需给每个词分配 WordState。
  stats.new += index.size - states.length;
  stats.total = index.size;
  return { stats, list };
}

// 仅保留最近一次汇总，合并同一版本的并发请求。词库被替换后引用也会变化。
let cached: {
  book: Wordbook | null;
  date: string;
  revision: number;
  result: ReturnType<typeof compute>;
} | undefined;

export function loadStats(book: Wordbook | null, date: string, revision: number) {
  if (cached && cached.book === book && cached.date === date && cached.revision === revision) {
    return cached.result;
  }
  const result = compute(book, date);
  cached = { book, date, revision, result };
  result.catch(() => { if (cached?.result === result) cached = undefined; });
  return result;
}
