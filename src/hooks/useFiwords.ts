import { useCallback, useEffect, useState } from "react";
import type { Settings, Wordbook, Progress, Checkin, MemoryFile } from "../lib/types";
import { loadSettings, saveSettings, defaultSettings, applyTheme } from "../lib/storage/settings";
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
      applyTheme(next.theme);
      setSettings(next);
      return next;
    },
    [],
  );

  const activeWordbook =
    wordbooks.find((w) => w.id === settings?.activeWordbookId) ??
    wordbooks[0] ??
    null;

  const selectWordbook = useCallback(
    (id: string) => updateSettings({ activeWordbookId: id }),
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
      if (settings?.activeWordbookId === id) {
        const remaining = wordbooks.filter((w) => w.id !== id);
        await updateSettings({ activeWordbookId: remaining[0]?.id ?? "" });
      }
      await refresh();
    },
    [refresh, settings, updateSettings, wordbooks],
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
    activeWordbook,
    loading,
    refresh,
    updateSettings,
    selectWordbook,
    addWordbook,
    removeWordbook,
    doExportMemory,
    doImportMemory,
    saveWordbook,
  };
}

/** 共享数据类型：供各页面声明 props */
export type FiwordsData = ReturnType<typeof useFiwords>;
