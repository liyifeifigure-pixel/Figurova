import type { WordLookupProvider, LookupResult, Meaning } from "./types";
import { freeDictionaryProvider } from "./freeDictionary";
import { wiktionaryProvider } from "./wiktionary";
import { cnProvider } from "./cnProvider";

// 免费查词平台清单（无 Key、CORS 友好）。中文词典置首，作为默认推荐。
export const lookupProviders: WordLookupProvider[] = [
  cnProvider,
  freeDictionaryProvider,
  wiktionaryProvider,
];

export function getLookupProvider(id: string): WordLookupProvider {
  return lookupProviders.find((p) => p.id === id) ?? lookupProviders[0];
}

export type { WordLookupProvider, LookupResult, Meaning };
