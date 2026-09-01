import { useCallback, useEffect, useState } from "react";
import type { Settings, Wordbook, Progress, Checkin, MemoryFile } from "../lib/types";
import { loadSettings, saveSettings, defaultSettings, applyTheme, applyAppearance } from "../lib/storage/settings";
import { loadWordbooks, saveWordbook, deleteWordbook, seedBuiltins } from "../lib/storage/wordbooks";
import { loadAllProgress } from "../lib/storage/progress";
import { loadCheckins } from "../lib/storage/checkins";
import {
  exportMemoryFile,
  importMemoryFile,
  importWordbookFile,
} from "../lib/storage/io";

/** 全局数据钩子：加载设置/词库/进度，并暴露各项操作 */
export function useFiwords(builtinSeeds: any[] = []) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [wordbooks, setWordbooks] = useState<Wordbook[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const [s, w, p, c] = await Promise.all([
      loadSettings(),
      loadWordbooks(),
      loadAllProgress(),
      loadCheckins(),
    ]);
    setSettings(s);
    setWordbooks(w);
    setProgress(p);
    setCheckins(c);
    setLoading(false);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (builtinSeeds.length) {
        try {
          await seedBuiltins(builtinSeeds);
        } catch {
          /* 忽略种子失败 */
        }
      }
      if (mounted) await refresh();
    })();
    return () => {
      mounted = false;
    };
  }, [builtinSeeds, refresh]);

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const cur = (await loadSettings()) ?? defaultSettings();
      const next = { ...cur, ...patch };
      await saveSettings(next);
      applyAppearance(next);
      setSettings(next);
      return next;
    },
    [],
  );

  const activeWordbooks =
    settings?.activeWordbookIds
      ?.map((id) => wordbooks.find((w) => w.id === id))
      .filter(Boolean) as Wordbook[] ?? [];

  const currentStudyWordbook =
    wordbooks.find((w) => w.id === settings?.currentStudyWordbookId) ??
    activeWordbooks[0] ??
    wordbooks[0] ??
    null;

  /** 切换当前学习页 Tab 的词库 */
  const setCurrentStudyWordbook = useCallback(
    (id: string) => updateSettings({ currentStudyWordbookId: id }),
    [updateSettings],
  );

  /** 将词库加入/移出在学列表 */
  const toggleStudyWordbook = useCallback(
    async (id: string) => {
      const cur = await loadSettings();
      const ids = cur.activeWordbookIds ?? [];
      const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
      const patch: Partial<Settings> = { activeWordbookIds: next };
      if (cur.currentStudyWordbookId === id && !next.includes(id)) {
        patch.currentStudyWordbookId = next[0];
      }
      await updateSettings(patch);
    },
    [updateSettings],
  );

  const selectWordbook = useCallback(
    (id: string) => updateSettings({ activeWordbookIds: [id], currentStudyWordbookId: id }),
    [updateSettings],
  );

  const addWordbook = useCallback(
    async (text: string, format: "json" | "csv" | "tsv" | "txt") => {
      const wb = await importWordbookFile(text, format);
      await refresh();
      return wb;
    },
    [refresh],
  );

  const removeWordbook = useCallback(
    async (id: string) => {
      await deleteWordbook(id);
      const ids = (settings?.activeWordbookIds ?? []).filter((x) => x !== id);
      const nextCurrent = settings?.currentStudyWordbookId === id ? ids[0] : settings?.currentStudyWordbookId;
      await updateSettings({ activeWordbookIds: ids, currentStudyWordbookId: nextCurrent ?? ids[0] });
      await refresh();
    },
    [refresh, settings, updateSettings],
  );

  const doExportMemory = useCallback(async (): Promise<MemoryFile> => {
    return exportMemoryFile();
  }, []);

  const doImportMemory = useCallback(
    async (file: MemoryFile) => {
      await importMemoryFile(file);
      await refresh();
    },
    [refresh],
  );

  return {
    settings,
    wordbooks,
    progress,
    checkins,
    activeWordbooks,
    currentStudyWordbook,
    activeWordbook: currentStudyWordbook, // 兼容旧代码（逐步迁移后可移除）
    loading,
    refresh,
    updateSettings,
    selectWordbook,
    toggleStudyWordbook,
    setCurrentStudyWordbook,
    addWordbook,
    removeWordbook,
    doExportMemory,
    doImportMemory,
    saveWordbook,
  };
}

/** 共享数据类型：供各页面声明 props */
export type FiwordsData = ReturnType<typeof useFiwords>;
