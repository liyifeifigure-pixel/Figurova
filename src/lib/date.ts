// 时区安全的本地日期工具。
// 关键约定：禁止用 new Date().toISOString().slice(0, 10) 取"今天"——
// 东八区在本地凌晨（仍属 UTC 前一天）会把日期回退一天，导致排期/到期错乱。
// 统一用本地日历运算 + 本地格式化（YYYY-MM-DD）。

function pad2(n: number): string {
  return n < 10 ? "0" + n : "" + n;
}

/** Date -> 本地 YYYY-MM-DD */
export function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 今天（本地），可偏移 offsetDays 天 */
export function todayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return localDateStr(d);
}

/** 在 base(YYYY-MM-DD) 上偏移 offset 天，返回本地日期串 */
export function addDays(base: string, offset: number): string {
  const [y, m, d] = base.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offset);
  return localDateStr(dt);
}

/** a - b 的相差天数（整数） */
export function diffDays(a: string, b: string): number {
  return Math.round((parseLocal(a).getTime() - parseLocal(b).getTime()) / 86400000);
}

function parseLocal(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** dueDate 是否已在 today 或之前到期 */
export function isDue(dueDate: string, today: string): boolean {
  return dueDate <= today;
}

/** YYYY-MM-DD -> "M月D日" */
export function formatHuman(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${m}月${d}日`;
}
