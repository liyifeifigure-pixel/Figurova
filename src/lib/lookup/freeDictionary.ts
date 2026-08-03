import type { LookupResult, Meaning, WordLookupProvider } from "./types";

// Free Dictionary API（dictionaryapi.dev）—— 免费、无 Key、支持 CORS。
const ENDPOINT = "https://api.dictionaryapi.dev/api/v2/entries/en/";

export const freeDictionaryProvider: WordLookupProvider = {
  id: "freedictionary",
  name: "Free Dictionary",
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
    const phonetic =
      arr[0]?.phonetic ||
      arr[0]?.phonetics?.find((p: any) => p?.text)?.text ||
      undefined;
    const meanings: Meaning[] = [];
    for (const entry of arr) {
      for (const m of entry?.meanings ?? []) {
        for (const d of m?.definitions ?? []) {
          meanings.push({
            partOfSpeech: m.partOfSpeech,
            definition: d.definition,
            example: d.example,
          });
        }
      }
    }
    return { word, phonetic, meanings, source: this.name };
  },
};
