import type { Lang } from "./types";
import { zh } from "./zh";
import { en } from "./en";

// 当前语言保存在模块级状态，App 在设置加载/切换时同步。
let lang: Lang = "zh";
const packs: Record<Lang, Record<string, string>> = { zh, en };

export type { Lang };
export { zh, en };

export function getLang(): Lang {
  return lang;
}

export function setLang(l: Lang): void {
  lang = l;
}

/**
 * 取翻译文案。支持 {name} 形式的变量替换。
 * 找不到时回退中文，再回退 key 本身，保证不出现空白。
 */
export function t(key: string, vars?: Record<string, string | number>): string {
  const pack = packs[lang] ?? zh;
  let s: string | undefined = pack[key];
  if (s == null) s = zh[key];
  if (s == null) s = key;
  if (vars) {
    for (const k of Object.keys(vars)) {
      s = s.replace(new RegExp("\\{" + k + "\\}", "g"), String(vars[k]));
    }
  }
  return s;
}
