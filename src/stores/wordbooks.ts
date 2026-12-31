import { loadCatalog, describeBook, cacheCatalog, type BookInfo } from "@/lib/storage/catalog";
import { create } from "zustand";
import type { Settings, Wordbook } from "@/lib/types";
import { wordKey } from "@/lib/types";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "@/lib/storage/settings";
import {
  listWordbooks, existingWordbookIds, readBooks, sortBooks,
  removeWordbook as removeWordbookRow,
  saveWordbook,
  saveWordbooks,
  uniqueId,
} from "@/lib/storage/wordbooks";
import { deleteProgressOfWordbook, learnedWordKeys } from "@/lib/storage/db";
import { listPlans, removePlan, savePlan } from "@/lib/storage/plans";
import { loadBuiltinWordbooks, loadManifest } from "@/lib/builtin/seed";
import { detectFormat, parseWordbookText, slug } from "@/lib/wordbook/parse";
import { DEFAULT_INTERVALS, type SchedulerConfig } from "@/modules/scheduler/scheduler";
import { buildStudyPlan, type StudyPlan } from "@/modules/scheduler/planner";

interface WordbooksState {
  ready: boolean;
  error: string | null;
  /** 是否正在首次播种内置词库 */
  seeding: boolean;
  /** 启动时只含在学词库，浏览全部词库前调用 loadLibrary。 */
  wordbooks: Wordbook[];
  catalog: BookInfo[];
  loadBook: (id: string) => Promise<Wordbook>;
  libraryReady: boolean;
  loadLibrary: () => Promise<void>;
  settings: Settings;
  /** 学习日程表：wordbookId -> plan（一本词库一张） */
  plans: Record<string, StudyPlan>;
  init: () => Promise<void>;
  importFromText: (text: string, filename: string) => Promise<Wordbook>;
  remove: (id: string) => Promise<void>;
  setEnabled: (id: string, enabled: boolean) => Promise<void>;
  setCurrent: (id: string) => Promise<void>;
  /** 挑战分组每组词数 */
  setChallengeGroupSize: (size: number) => Promise<void>;
  /** 挑战页停留的词库 */
  setChallengeWordbookId: (id: string) => Promise<void>;
  /** 挑战答对后自动进下一题的停留时长（毫秒） */
  setChallengeAutoNextMs: (ms: number) => Promise<void>;
  setSoundEnabled: (enabled: boolean) => Promise<void>;
  /** 朗读音量 0–1 */
  setSpeechVolume: (volume: number) => Promise<void>;
  /** 朗读语速 0.5–1.5 */
  setSpeechRate: (rate: number) => Promise<void>;
  /** 长按删除键清空整个输入 */
  setClearOnLongPress: (enabled: boolean) => Promise<void>;
  setFontWeightLatin: (weight: number) => Promise<void>;
  setFontWeightCjk: (weight: number) => Promise<void>;
  /** 加入学习：按选定的高强度天数生成日程表并启用词库 */
  joinStudy: (id: string, highDays: number) => Promise<StudyPlan>;
  /** 移出学习：停用词库，按需保留或清除进度 */
  leaveStudy: (id: string, keepProgress: boolean) => Promise<void>;
}

/** 由全局设置拼出 scheduler 配置；间隔固定用默认表 */
export function schedulerConfigFrom(settings: Settings): SchedulerConfig {
  return {
    newPerDay: settings.newPerDay,
    intervals: DEFAULT_INTERVALS,
    dailyReviewCap: settings.dailyReviewCap,
    passGrade: 2,
  };
}

/** 保证 init 只真正跑一次（React 18 StrictMode 会重复触发 effect） */
let bootPromise: Promise<void> | null = null;

let libraryPromise: Promise<void> | undefined;

export const useWordbooks = create<WordbooksState>((set, get) => ({
  ready: false,
  error: null,
  seeding: false,
  wordbooks: [],
  catalog: [],
  loadBook: async id => {
    const existing = get().wordbooks.find(w => w.id === id);
    if (existing) return existing;
    const [book] = await readBooks([id]);
    if (!book) throw new Error("词库不存在");
    return book;
  },
  libraryReady: false,
  loadLibrary: async () => {
    await get().init();
    if (get().error) throw new Error(get().error!);
    if (get().libraryReady) return;
    if (!libraryPromise) {
      libraryPromise = (async () => {
        const [catalog, plans] = await Promise.all([loadCatalog(get().wordbooks), loadPlanMap()]);
        set({ catalog, plans, libraryReady: true });
      })().finally(() => { libraryPromise = undefined; });
    }
    await libraryPromise;
  },
  settings: { ...DEFAULT_SETTINGS },
  plans: {},

  init: () => {
    if (!bootPromise) bootPromise = bootstrap(set);
    return bootPromise;
  },

  importFromText: async (text, filename) => {
    const format = detectFormat(filename);
    const parsed = parseWordbookText(text, format, { id: desiredId(text, format, filename) });

    await get().loadLibrary();
    const existing = get().catalog;
    const clash = existing.find((w) => w.id === parsed.id);
    // 撞上内置词库就换个 id，绝不覆盖内置；撞上自己导入的则视为重新导入，就地更新
    if (clash?.builtin) {
      parsed.id = uniqueId(parsed.id, new Set(existing.map((w) => w.id)));
    }
    parsed.importedAt = new Date().toISOString();

    cacheCatalog(null);
    await saveWordbook(parsed);
    const catalog = sortBooks([...get().catalog.filter(w => w.id !== parsed.id), describeBook(parsed)]);
    cacheCatalog(catalog);
    set({ catalog, wordbooks: get().wordbooks.map(w => w.id === parsed.id ? parsed : w) });
    return parsed;
  },

  remove: async (id) => {
    const target = get().catalog.find((w) => w.id === id);
    if (!target || target.builtin) return;

    cacheCatalog(null);
    await removeWordbookRow(id);
    await removePlan(id);

    const settings = get().settings;
    const enabledWordbookIds = settings.enabledWordbookIds.filter((x) => x !== id);
    const currentWordbookId =
      settings.currentWordbookId === id ? enabledWordbookIds[0] : settings.currentWordbookId;
    const next: Settings = { ...settings, enabledWordbookIds, currentWordbookId };

    await saveSettings(next);
    const plans = { ...get().plans };
    delete plans[id];
    const catalog = get().catalog.filter(w => w.id !== id);
    cacheCatalog(catalog);
    set({ catalog, wordbooks: get().wordbooks.filter(w => w.id !== id), settings: next, plans });
  },

  setEnabled: async (id, enabled) => {
    const book = enabled ? await get().loadBook(id) : null;
    const settings = get().settings;
    const ids = new Set(settings.enabledWordbookIds);
    if (enabled) ids.add(id);
    else ids.delete(id);

    const enabledWordbookIds = [...ids];
    let currentWordbookId = settings.currentWordbookId;
    if (!enabled && currentWordbookId === id) currentWordbookId = enabledWordbookIds[0];
    if (enabled && !currentWordbookId) currentWordbookId = id;

    const next: Settings = { ...settings, enabledWordbookIds, currentWordbookId };
    const kept = get().wordbooks.filter(w => w.id !== id);
    set({ settings: next, wordbooks: book ? sortBooks([...kept, book]) : kept });
    await saveSettings(next);
  },

  setCurrent: async (id) => {
    const book = await get().loadBook(id);
    const settings = get().settings;
    // 「设为当前」隐含加入学习
    const enabledWordbookIds = settings.enabledWordbookIds.includes(id)
      ? settings.enabledWordbookIds
      : [...settings.enabledWordbookIds, id];

    const next: Settings = { ...settings, enabledWordbookIds, currentWordbookId: id };
    const books = get().wordbooks;
    set({ settings: next, wordbooks: books.includes(book) ? books : sortBooks([...books, book]) });
    await saveSettings(next);
  },

  setChallengeGroupSize: async (size) => {
    const next: Settings = { ...get().settings, challengeGroupSize: size };
    set({ settings: next });
    await saveSettings(next);
  },

  setChallengeWordbookId: async (id) => {
    const next: Settings = { ...get().settings, challengeWordbookId: id };
    set({ settings: next });
    await saveSettings(next);
  },

  setChallengeAutoNextMs: async (ms) => {
    const next: Settings = { ...get().settings, challengeAutoNextMs: ms };
    set({ settings: next });
    await saveSettings(next);
  },

  setSoundEnabled: async (enabled) => {
    const next: Settings = { ...get().settings, soundEnabled: enabled };
    set({ settings: next });
    await saveSettings(next);
  },

  setSpeechVolume: async (volume) => {
    const next: Settings = { ...get().settings, speechVolume: volume };
    set({ settings: next });
    await saveSettings(next);
  },

  setSpeechRate: async (rate) => {
    const next: Settings = { ...get().settings, speechRate: rate };
    set({ settings: next });
    await saveSettings(next);
  },

  setClearOnLongPress: async (enabled) => {
    const next: Settings = { ...get().settings, clearOnLongPress: enabled };
    set({ settings: next });
    await saveSettings(next);
  },

  setFontWeightLatin: async (weight) => {
    const next: Settings = { ...get().settings, fontWeightLatin: weight };
    set({ settings: next });
    await saveSettings(next);
  },

  setFontWeightCjk: async (weight) => {
    const next: Settings = { ...get().settings, fontWeightCjk: weight };
    set({ settings: next });
    await saveSettings(next);
  },

  joinStudy: async (id, highDays) => {
    const wb = await get().loadBook(id);

    // 已在别的词库里学过的词不重复排 —— 进度按词形全局归一
    const learned = await learnedWordKeys();
    const wordIds = wb.entries
      .map((e) => wordKey(e.word))
      .filter((k) => k.length > 0 && !learned.has(k));

    const plan = buildStudyPlan(
      { wordbookId: id, wordIds, highDays },
      schedulerConfigFrom(get().settings),
    );
    await savePlan(plan);

    // 加入学习 = 启用该词库；还没有当前词库时顺手设为当前
    const settings = get().settings;
    const enabledWordbookIds = settings.enabledWordbookIds.includes(id)
      ? settings.enabledWordbookIds
      : [...settings.enabledWordbookIds, id];
    const currentWordbookId = settings.currentWordbookId ?? id;
    const next: Settings = { ...settings, enabledWordbookIds, currentWordbookId };

    const loaded = get().wordbooks;
    const wordbooks = loaded.some(w => w.id === id) ? loaded : sortBooks([...loaded, wb]);
    set({ wordbooks, settings: next, plans: { ...get().plans, [id]: plan } });
    await saveSettings(next);

    return plan;
  },

  leaveStudy: async (id, keepProgress) => {
    const settings = get().settings;
    const enabledWordbookIds = settings.enabledWordbookIds.filter((x) => x !== id);
    const currentWordbookId =
      settings.currentWordbookId === id ? enabledWordbookIds[0] : settings.currentWordbookId;
    const next: Settings = { ...settings, enabledWordbookIds, currentWordbookId };

    await saveSettings(next);
    await removePlan(id);
    if (!keepProgress) await deleteProgressOfWordbook(id);

    const plans = { ...get().plans };
    delete plans[id];
    set({ settings: next, plans, wordbooks: get().wordbooks.filter(w => w.id !== id) });
  },
}));

type SetState = (partial: Partial<WordbooksState>) => void;

async function bootstrap(set: SetState): Promise<void> {
  try {
    const [initial, ids, manifest] = await Promise.all([
      loadSettings(), existingWordbookIds(), loadManifest().catch(() => null),
    ]);
    let settings = initial;
    if (!manifest && !ids.size) throw new Error("无法读取内置词库清单");
    if (manifest) {
      const needSync =
        !settings.builtinsSeeded ||
        ids.size === 0 ||
        settings.builtinsVersion !== manifest.version;

      if (needSync) {
        set({ seeding: true });
        try {
          const [books, stored] = await Promise.all([
            loadBuiltinWordbooks(manifest), ids.size ? listWordbooks() : Promise.resolve([]),
          ]);
          const nextIds = new Set(books.map((b) => b.id));
          // 清单里已经下线的内置词库：连同它派生的进度一起清掉
          const stale = stored.filter((w) => w.builtin && !nextIds.has(w.id));
          const staleIds = new Set(stale.map((w) => w.id));

          cacheCatalog(null);
          await saveWordbooks(books);
          for (const w of stale) await removeWordbookRow(w.id);

          const imported = stored.filter(w => !w.builtin && !nextIds.has(w.id));
          cacheCatalog(sortBooks([...books, ...imported].map(describeBook)));

          const enabledWordbookIds = settings.enabledWordbookIds.filter((id) => !staleIds.has(id));
          const currentWordbookId =
            settings.currentWordbookId && staleIds.has(settings.currentWordbookId)
              ? enabledWordbookIds[0]
              : settings.currentWordbookId;

          settings = {
            ...settings,
            builtinsSeeded: true,
            builtinsVersion: manifest.version,
            enabledWordbookIds,
            currentWordbookId,
          };
          await saveSettings(settings);
        } finally {
          set({ seeding: false });
        }
      }
    }

    const wordbooks = await readBooks(settings.enabledWordbookIds);
    set({ ready: true, error: null, wordbooks, settings });
  } catch (err) {
    set({
      ready: true,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/** 把日程表列表摊成 wordbookId -> plan 的映射 */
async function loadPlanMap(): Promise<Record<string, StudyPlan>> {
  const plans = await listPlans();
  return Object.fromEntries(plans.map((p) => [p.wordbookId, p]));
}

/** 导入 id 的取法：JSON 里声明了 id 就用它，否则用文件名 —— 避免同名文件互相覆盖 */
function desiredId(text: string, format: string, filename: string): string {
  if (format === "json") {
    try {
      const raw = JSON.parse(text) as unknown;
      if (raw && typeof raw === "object") {
        const id = (raw as Record<string, unknown>).id;
        if (typeof id === "string" && id.trim()) return slug(id);
      }
    } catch {
      // 交给 parseWordbookText 抛出更准确的错误
    }
  }
  return slug(filename.replace(/\.[^.]+$/, ""));
}