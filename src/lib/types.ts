/** 词库条目。字段名与开放词库格式（fields 数组）一一对应。 */
export interface WordEntry {
  word: string;
  phonetic?: string;
  phoneticUk?: string;
  meaning: string;
  example?: string;
  exampleCn?: string;
  /** 补充解释（可选） */
  detail?: string;
}

export interface Wordbook {
  id: string;
  name: string;
  description?: string;
  author?: string;
  version?: string;
  /** 声明 words 每列的字段名，缺省用 DEFAULT_FIELDS */
  fields: string[];
  entries: WordEntry[];
  /** 随安装包附带的内置词库，不可删除 */
  builtin?: boolean;
  /** 内置词库在清单里的顺序，用于列表展示排序 */
  order?: number;
  importedAt?: string;
}

/**
 * 挑战分组：一本词库一条。
 *
 * 按 size 把该词库全部词形随机切组，随机顺序落库 —— 不落库的话每次进页面
 * 都重排一次，「第 N 组」就不是同一批词了。seed 决定这一批分组的随机结果，
 * 重新分组即换一个 seed。
 *
 * 已完成的分组是冻结的：改每组词数或重新分组时都不动它，只把剩下的词重切，
 * 否则用户做完一半再去调词数，做过的组会散掉。
 */
export interface ChallengeGroup {
  /** 归一化词形；这里只固定「哪几个词一组」，出题顺序由答题页每次进入时重排 */
  keys: string[];
  /** 整组答对过一次就算完成：格子标绿，重切分组时也不再参与 */
  done: boolean;
}

export interface ChallengeGroups {
  wordbookId: string;
  /** 每组词数；已完成的分组保留自己的原词数，这个值只管新切出来的组 */
  size: number;
  seed: number;
  groups: ChallengeGroup[];
  createdAt: string;
}

export type ThemeMode = "light" | "dark";

export interface Settings {
  /** 参与学习的词库（可多本） */
  enabledWordbookIds: string[];
  /** 当前词库：决定新词的释义优先取哪一份，也用于学习页标题 */
  currentWordbookId?: string;
  newPerDay: number;
  /** 每日复习上限，0 = 不限 */
  dailyReviewCap: number;
  theme: ThemeMode;
  themeTransition: boolean;
  spellTest: boolean;
  newWordMode: "normal" | "type";
  /** 挑战分组：每组词数，默认 50 */
  challengeGroupSize: number;
  /** 挑战页上次停留的词库；离开再回来仍停在这一本，与 currentWordbookId 无关 */
  challengeWordbookId?: string;
  /** 挑战答对后自动进下一题的停留时长（毫秒），默认 400 */
  challengeAutoNextMs: number;
  /** 英文（单词卡词形、音标）字重，默认 600 */
  fontWeightLatin: number;
  /** 中文（释义、选项）字重，默认 400 */
  fontWeightCjk: number;
  /** 全局声音开关：关闭后点击发音键不再朗读 */
  soundEnabled: boolean;
  /** 朗读音量，0–1，默认 1（拉满） */
  speechVolume: number;
  /** 朗读语速，0.5–1.5，标准值 0.7 */
  speechRate: number;
  /** 长按删除键清空整个输入，默认开启 */
  clearOnLongPress: boolean;
  /** 内置词库是否已写入本地库（只播种一次） */
  builtinsSeeded: boolean;
  /** 已对齐的内置词库清单版本；与清单不一致时重新播种并清理下线词库 */
  builtinsVersion?: number;
}

/**
 * 学习进度。
 *
 * 关键约定：进度按【词形】归一，不按词库。
 * 同一个词出现在多本词库里时只学一次；`sourceWordbookId` 记录
 * 首次学到它时所在的那本词库，复习时固定显示那一份释义 ——
 * 避免同一个词因为切换词库而释义漂移。
 */
export interface Progress {
  /** 归一化词形（小写 + 去首尾空白），全局唯一 */
  key: string;
  /** 首次学到该词时所在词库 */
  sourceWordbookId: string;
  state: WordState;
  reviewCount: number;
  lastReviewDate?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * 每日打卡 = 当天计划 + 当天完成。
 *
 * 计划和完成都按【归一化词形】记，同一天再进软件直接按计划恢复，
 * 不再用「日期种子重新洗牌」——池子变了洗牌结果就会变，会抽到另一批词。
 * planScope 是计划归属（词库组合 + 每日上限），换了词库或改了上限才重排计划。
 */
export interface Checkin {
  date: string;
  newDone: number;
  reviewDone: number;
  correctCount: number;
  totalDone: number;
  /** 计划归属；与当前设置不一致时旧计划作废，重新生成 */
  planScope?: string;
  /** 当日计划的新词（顺序即出题顺序） */
  plannedNewIds?: string[];
  /** 当日计划的复习词 */
  plannedReviewIds?: string[];
  /** 当日已完成的新词，用于去重和恢复 */
  completedNewIds?: string[];
  /** 当日已完成的复习词 */
  completedReviewIds?: string[];
}

/** 与 scheduler 模块共用的词状态（此处避免循环依赖，只做类型引用） */
export interface WordState {
  id: string;
  learnDay: string | null;
  stage: number;
  dueDay: string | null;
  reps: number;
  lapses: number;
  status: "new" | "learning" | "review" | "mastered";
}

/** 归一化词形：跨词库判重的唯一键 */
export function wordKey(word: string): string {
  return word.trim().toLowerCase();
}