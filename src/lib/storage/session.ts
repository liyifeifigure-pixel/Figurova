/**
 * 今日打卡的断点续做快照。
 *
 * 只存「进度」：走到哪一段、这一批是哪些词、各自停在哪个词，
 * 不存输入框里的半截字母、也不存当前题的作答状态 —— 重进后从当前词重来。
 *
 * 按日期隔离，隔天自动失效。挑战页不读这份快照，每次进入照旧重来。
 */

export type SessionPhase = "pick" | "type" | "spell" | "review" | "done";

export interface StudySession {
  date: string;
  /** 队列归属：词库组合 + 每日新词上限。换了词库就不再恢复旧进度 */
  scope: string;
  phase: SessionPhase;
  /** 今天的队列总长（含本次会话已完成的词），进度条按它算 */
  totalToday: number;
  doneCount: number;
  /** 复习停在哪一个词（按词形记，已评过的词重进后不在队列里也不会跳词） */
  reviewKey: string;
  /** 打字与拼写共用的这一批（归一化词形，保持顺序） */
  batchKeys: string[];
  /** 拼错待回炉的词 */
  reflowKeys: string[];
  /** 选释义阶段剩下的队列，含答错排到队尾的词 */
  pickQueue: string[];
  pickRound: number;
  /** 打字 / 拼写各自停在哪个词（按词形记，重启后批次变短也不会跳词） */
  typeKey: string;
  spellKey: string;
  /** 拼错后正在单独重练的词，旧快照无此字段 */
  retryKey?: string;
  /** 至少完整过完一遍打字的新词（跨回炉轮累积），进度条的打字分按它算；旧快照没有就按光标位置推 */
  typedKeys?: string[];
}

const KEY = "figurova.studySession";

/** 队列归属：换了当前词库、启用组合或每日上限，旧快照就作废 */
export function queueScope(
  date: string,
  s: { currentWordbookId?: string | null; enabledWordbookIds: string[]; newPerDay: number },
): string {
  return [date, s.currentWordbookId ?? "", s.enabledWordbookIds.join(","), s.newPerDay].join("|");
}

export function loadSession(date: string): StudySession | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as StudySession;
    return s && s.date === date ? s : null;
  } catch {
    return null;
  }
}

export function saveSession(session: StudySession): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // 存储不可用就退回「重进从头开始」，不影响打卡本身
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 同上
  }
}
