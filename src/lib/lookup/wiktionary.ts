import type { LookupResult, Meaning, WordLookupProvider } from "./types";

// Wiktionary REST 定义接口 —— 免费、无 Key、支持 CORS。
const ENDPOINT = "https://en.wiktionary.org/api/rest_v1/page/definition/";

export const wiktionaryProvider: WordLookupProvider = {
  id: "wiktionary",
  name: "Wiktionary",
  async lookup(word: string): Promise<LookupResult> {
    const res = await fetch(ENDPOINT + encodeURIComponent(word.trim()));
    if (res.status === 404) {
      return { word, meanings: [], source: this.name };
    }
    if (!res.ok) {
      throw new Error("HTTP " + res.status);
    }
    const data = await res.json();
    const arr: any[] = Array.isArray(data) ? data : [];
    const meanings: Meaning[] = [];
    for (const entry of arr) {
      const pos = entry?.partOfSpeech;
      for (const d of entry?.definitions ?? []) {
        meanings.push({
          partOfSpeech: pos,
          definition: d.definition,
          example: Array.isArray(d.examples) ? d.examples[0] : undefined,
        });
      }
    }
    return { word, meanings, source: this.name };
  },
};
