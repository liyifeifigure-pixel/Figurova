// 领域类型定义（纯前端、IndexedDB 存储、可导出/导入）。
import type { SrsState } from "./srs/types";
import type { Lang } from "./i18n/types";

/** 单词条目（内部模型，字段已展开为命名属性，便于访问） */
export interface WordEntry {
  word: string;
  phonetic?: string;
  meaning: string;
  example?: string;
  exampleCn?: string;
  /** 原始字段字典，保留未映射到命名属性的额外列，方便扩展 */
  raw?: Record<string, string>;
}

/** 词库（开放格式 + 内部展开后的 entries） */
export interface Wordbook {
  id: string;
  name: string;
  description?: string;
  author?: string;
  version?: string;
  /** 字段顺序，用于导出时还原为数组格式 */
  fields: string[];
  entries: WordEntry[];
  /** 是否为内置词库（内置词库默认不可删除） */
  builtin?: boolean;
  /** 导入时间（ISO 串），仅导入词库有 */
  importedAt?: string;
}

export type ThemeMode = "light" | "dark";

/** 全局设置（也是记忆文件核心内容之一） */
export interface Settings {
  /** 当前激活词库 id */
  activeWordbookId: string;
  /** 每天新词目标 */
  newPerDay: number;
  /** 每天复习上限（仅旧词），0 表示不限 */
  reviewCap: number;
  theme: ThemeMode;
  /** 主题切换动画：圆形扩散过渡（默认开启） */
  themeTransition: boolean;
  /** 使用的记忆算法 id */
  algorithmId: string;
  /** UI 语言（仅切 UI 壳文案，词库内容不参与翻译） */
  language: Lang;
  /** 测试时要求拼写（直接拼英文，对错决定 SM-2 评分，与四档自评互斥） */
  spellTest: boolean;
  /** 拼写近似匹配容差（百分比 0-100），低于此相似度判为错误 */
  spellTolerance: number;
  /** 联网查词平台 id（免费、无 Key、CORS 友好） */
  lookupProvider: string;
}

/** 单条单词的学习进度（IndexedDB 主键 = wordbookId::wordId） */
export interface Progress {
  wordbookId: string;
  wordId: string;
  state: SrsState;
  /** 累计复习次数 */
  reviewCount: number;
  lastReviewDate?: string;
  createdAt: string;
  updatedAt: string;
}

/** 每日打卡记录（主键 = date YYYY-MM-DD） */
export interface Checkin {
  date: string;
  newDone: number;
  reviewDone: number;
  correctCount: number;
  totalDone: number;
}

/** 记忆文件 = 账号快照（导出即备份，导入即切换账号） */
export interface MemoryFile {
  app: "fiwords";
  format: "memory";
  version: 1;
  exportedAt: string;
  settings: Settings;
  /** 关联的本地词库 id 列表（仅记录，不打包词库内容） */
  wordbookIds: string[];
  progress: Progress[];
  checkins: Checkin[];
}
