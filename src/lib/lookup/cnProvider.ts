import type { LookupResult, Meaning, WordLookupProvider } from "./types";
import { freeDictionaryProvider } from "./freeDictionary";

// 中文词典：基于 MyMemory 翻译 API（免费、无 Key、支持 CORS）。
// 英文词 -> 中文翻译（主释义） + 英文详细释义（补充，避免多义歧义）
// 中文词 -> 英文翻译
// 核心学习功能仍完全离线，仅此查词入口联网。
const HAS_CN = /[一-龥]/;
const MM = "https://api.mymemory.translated.net/get";

async function translate(text: string, from: string, to: string): Promise<string | null> {
  try {
    const res = await fetch(`${MM}?q=${encodeURIComponent(text)}&langpair=${from}|${to}`);
    if (!res.ok) return null;
    const data = await res.json();
    const txt = data?.responseData?.translatedText;
    return txt ? String(txt).trim() : null;
  } catch {
    return null;
  }
}

async function getFreeDict(word: string): Promise<LookupResult | null> {
  try {
    return await freeDictionaryProvider.lookup(word);
  } catch {
    return null;
  }
}

export const cnProvider: WordLookupProvider = {
  id: "cn",
  name: "中文词典",
  async lookup(word: string): Promise<LookupResult> {
    const w = word.trim();
    if (!w) return { word: w, meanings: [], source: this.name };

    if (HAS_CN.test(w)) {
      // 中文词 -> 英文翻译
      const en = await translate(w, "zh-CN", "en");
      return { word: w, meanings: en ? [{ definition: en }] : [], source: this.name };
    }

    // 英文词：中文翻译（主释义） + 英文详细释义（补充）
    const [zh, fd] = await Promise.all([
      translate(w, "en", "zh-CN"),
      getFreeDict(w),
    ]);

    const meanings: Meaning[] = [];
    if (zh) meanings.push({ partOfSpeech: "中文", definition: zh });
    if (fd && fd.meanings.length) {
      for (const m of fd.meanings.slice(0, 8)) meanings.push(m);
    }

    if (meanings.length === 0) {
      return { word: w, meanings: [], source: this.name };
    }
    return { word: w, phonetic: fd?.phonetic, meanings, source: this.name };
  },
};
