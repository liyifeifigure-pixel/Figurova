// 词库解析与归一化。
// 支持开放格式 JSON，以及 CSV / TSV / TXT 文本导入，统一转为内部 Wordbook。
import type { Wordbook, WordEntry } from "../types";

/** 标准字段顺序（当词库未声明 fields 时使用） */
export const DEFAULT_FIELDS = ["word", "phonetic", "phoneticUk", "meaning", "example", "exampleCn"];

function slug(s: string): string {
  const out = (s || "wb")
    .toLowerCase()
    .replace(/[^a-z0-9一-龥]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return out || "wb";
}

/** 将任意输入归一化为合法的 Wordbook（去重、校验、补全字段） */
export function normalizeWordbook(
  input: any,
  opts?: { builtin?: boolean; id?: string },
): Wordbook {
  if (!input || typeof input !== "object") {
    throw new Error("词库格式无效：根节点必须是对象");
  }
  const id = opts?.id ?? String(input.id ?? slug(String(input.name || "wordbook")));
  const name = String(input.name || "未命名词库");
  const fields: string[] =
    Array.isArray(input.fields) && input.fields.length
      ? input.fields.map(String)
      : DEFAULT_FIELDS.slice();

  const rawWords = Array.isArray(input.words) ? input.words : [];
  const entries: WordEntry[] = [];
  const seen = new Set<string>();

  for (const w of rawWords) {
    const e = toEntry(w, fields);
    if (!e) continue;
    const key = e.word.toLowerCase();
    if (seen.has(key)) continue; // 词形去重
    seen.add(key);
    entries.push(e);
  }

  if (!entries.length) {
    throw new Error("词库没有任何有效单词");
  }

  return {
    id,
    name,
    description: input.description ? String(input.description) : undefined,
    author: input.author ? String(input.author) : undefined,
    version: input.version != null ? String(input.version) : undefined,
    fields,
    entries,
    builtin: !!opts?.builtin,
    kind: input.kind === "formula" ? "formula" : undefined,
  };
}

function toEntry(w: any, fields: string[]): WordEntry | null {
  const raw: Record<string, string> = {};
  if (Array.isArray(w)) {
    fields.forEach((f, i) => (raw[f] = w[i] != null ? String(w[i]) : ""));
  } else if (w && typeof w === "object") {
    fields.forEach((f) => (raw[f] = w[f] != null ? String(w[f]) : ""));
  } else if (typeof w === "string") {
    raw.word = w.trim();
  } else {
    return null;
  }
  const word = (raw.word || "").trim();
  if (!word) return null;
  return {
    word,
    phonetic: raw.phonetic?.trim() || undefined,
    phoneticUk: raw.phoneticUk?.trim() || undefined,
    meaning: raw.meaning?.trim() || "",
    example: raw.example?.trim() || undefined,
    exampleCn: raw.exampleCn?.trim() || undefined,
    formula: raw.formula?.trim() || undefined,
    detail: raw.detail?.trim() || undefined,
    raw,
  };
}

/** 解析文本格式（json / csv / tsv / txt）为 Wordbook */
export function parseWordbookText(
  text: string,
  format: "json" | "csv" | "tsv" | "txt",
): Wordbook {
  if (format === "json") {
    return normalizeWordbook(JSON.parse(text));
  }
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) throw new Error("文件为空");

  if (format === "txt") {
    return normalizeWordbook({ words: lines.map((l) => [l]) });
  }

  const sep = format === "tsv" ? "\t" : ",";
  const header = lines[0].split(sep).map((c) => c.trim());
  const HEADER_RE = /^(word|单词|词|phonetic|音标|meaning|释义|意思|example|例句|examplecn|例句译)$/i;
  const looksHeader = header.some((c) => HEADER_RE.test(c));

  if (!looksHeader) {
    // 无表头：按列数套用默认字段
    const colCount = header.length;
    const fields = DEFAULT_FIELDS.slice(0, Math.max(1, colCount));
    const rows = lines.map((l) => l.split(sep).map((c) => c.trim()));
    return normalizeWordbook({ fields, words: rows });
  }

  const dataLines = lines.slice(1);
  const rows = dataLines.map((l) => l.split(sep).map((c) => c.trim()));
  return normalizeWordbook({ fields: header, words: rows });
}
