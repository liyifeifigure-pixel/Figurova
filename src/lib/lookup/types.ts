// 联网查词：平台适配器接口 + 结果类型。
// 全部使用免费、无 Key、支持 CORS 的公开接口，核心功能仍保持离线。
export interface Meaning {
  partOfSpeech?: string;
  definition: string;
  example?: string;
}

export interface LookupResult {
  word: string;
  phonetic?: string;
  meanings: Meaning[];
  source: string;
}

export interface WordLookupProvider {
  id: string;
  name: string;
  lookup(word: string): Promise<LookupResult>;
}
