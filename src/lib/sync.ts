// 局域网同步：打包「记忆文件（设置+进度+打卡）+ 完整词库内容」，
// 供桌面端导出、手机端导入。与 io.ts 的 exportMemoryFile 互补——
// 后者只存词库 id 列表（不打包词库内容），同步需要连词库一起带。
import type { MemoryFile, Wordbook } from "./types";
import { exportMemoryFile, importMemoryFile } from "./storage/io";
import { loadWordbooks, saveWordbook } from "./storage/wordbooks";

export interface SyncPayload {
  app: "fiwords";
  type: "sync";
  version: 1;
  exportedAt: string;
  memory: MemoryFile;
  wordbooks: Wordbook[];
}

export interface SyncStats {
  wordbooks: number;
  words: number;
}

/** 构建同步数据包（桌面端导出） */
export async function buildSyncPayload(): Promise<SyncPayload> {
  const memory = await exportMemoryFile();
  const wordbooks = await loadWordbooks();
  return {
    app: "fiwords",
    type: "sync",
    version: 1,
    exportedAt: new Date().toISOString(),
    memory,
    wordbooks,
  };
}

/** 应用同步数据包（手机端导入，覆盖式：进度/打卡/设置整体替换，词库覆盖同 id） */
export async function applySyncPayload(payload: SyncPayload): Promise<SyncStats> {
  if (!payload || payload.app !== "fiwords" || payload.type !== "sync") {
    throw new Error("不是有效的同步数据");
  }
  await importMemoryFile(payload.memory);
  const wbs = payload.wordbooks ?? [];
  for (const wb of wbs) {
    if (wb && wb.id && Array.isArray(wb.entries)) {
      await saveWordbook(wb);
    }
  }
  const words = wbs.reduce((n, wb) => n + (wb.entries?.length ?? 0), 0);
  return { wordbooks: wbs.length, words };
}
