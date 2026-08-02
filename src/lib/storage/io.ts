// 导入/导出：两类文件
//   1) 词库文件（开放 JSON / CSV / TSV / TXT）—— 内容分享与制作
//   2) 记忆文件（MemoryFile JSON）—— 即"账号"，含设置 + 全部进度 + 打卡
import type { MemoryFile, Settings, Wordbook } from "../types";
import { loadSettings, saveSettings, defaultSettings } from "./settings";
import { loadAllProgress, saveProgress, clearAllProgress } from "./progress";
import { loadCheckins, saveCheckin, clearCheckins } from "./checkins";
import { loadWordbooks, saveWordbook } from "./wordbooks";
import { normalizeWordbook, parseWordbookText } from "../wordbook/normalize";

/** 导出记忆文件（账号快照） */
export async function exportMemoryFile(): Promise<MemoryFile> {
  const [settings, progress, checkins, wordbooks] = await Promise.all([
    loadSettings(),
    loadAllProgress(),
    loadCheckins(),
    loadWordbooks(),
  ]);
  return {
    app: "fiwords",
    format: "memory",
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    wordbookIds: wordbooks.map((w) => w.id),
    progress,
    checkins,
  };
}

/** 导入记忆文件：切换账号（覆盖设置/进度/打卡） */
export async function importMemoryFile(file: MemoryFile): Promise<void> {
  if (!file || file.app !== "fiwords" || file.format !== "memory") {
    throw new Error("不是有效的 Fiwords 记忆文件");
  }
  await clearAllProgress();
  await clearCheckins();
  const settings: Settings = { ...defaultSettings(), ...(file.settings ?? {}) };
  await saveSettings(settings);
  for (const p of file.progress ?? []) await saveProgress(p);
  for (const c of file.checkins ?? []) await saveCheckin(c);
}

/** 把内部 Wordbook 还原为开放格式 JSON 文本（字段对齐数组） */
export function serializeWordbook(wb: Wordbook): string {
  const known = ["word", "phonetic", "meaning", "example", "exampleCn"];
  const fields = wb.fields && wb.fields.length ? wb.fields : known;
  const words = wb.entries.map((e) =>
    fields.map((f) => ((e as any)[f] ?? e.raw?.[f] ?? "").toString()),
  );
  const out: any = { id: wb.id, name: wb.name, fields, words };
  if (wb.description) out.description = wb.description;
  if (wb.author) out.author = wb.author;
  if (wb.version != null) out.version = wb.version;
  return JSON.stringify(out, null, 2);
}

/** 从文本导入词库并写入存储 */
export async function importWordbookFile(
  text: string,
  format: "json" | "csv" | "tsv" | "txt" = "json",
): Promise<Wordbook> {
  const wb =
    format === "json"
      ? normalizeWordbook(JSON.parse(text))
      : parseWordbookText(text, format);
  await saveWordbook(wb);
  return wb;
}
