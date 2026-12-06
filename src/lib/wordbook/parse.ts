/**
 * 词库解析与归一化。
 *
 * 支持开放格式 JSON，以及 CSV / TSV / TXT 文本导入，统一转成内部 Wordbook。
 * 开放格式（与旧版一致，方便沿用已有词库文件）：
 *   { "id", "name", "description?", "author?", "version?", "fields": [...], "words": [[...], ...] }
 * words 每行是数组时按 fields 顺序取值；是对象时按字段名取值。
 */
import type { Wordbook, WordEntry } from "@/lib/types";

/** 未声明 fields 时按这个顺序套用 */
export const DEFAULT_FIELDS = ["word", "phonetic", "phoneticUk", "meaning", "example", "exampleCn"];

export type ImportFormat = "json" | "csv" | "tsv" | "txt";

export function detectFormat(filename: string): ImportFormat {
  const ext = filename.toLowerCase().split(".").pop();
  if (ext === "csv") return "csv";
  if (ext === "tsv") return "tsv";
  if (ext === "txt") return "txt";
  return "json";
}

/** 由名称生成合法 id */
export function slug(s: string): string {
  const out = (s || "wb")
    .toLowerCase()
    .replace(/[^a-z0-9一-龥]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return out || "wb";
}

export interface NormalizeOptions {
  builtin?: boolean;
  /** 指定 id，缺省由 name 生成 */
  id?: string;
  /** id 冲突时由调用方保证唯一，这里只做兜底后缀 */
  importedAt?: string;
}

/** 把任意输入归一化为合法 Wordbook：字段补全、词形去重、空词丢弃 */
export function normalizeWordbook(input: unknown, opts: NormalizeOptions = {}): Wordbook {
  if (!input || typeof input !== "object") {
    throw new Error("词库格式无效：根节点必须是对象");
  }
  const src = input as Record<string, unknown>;

  const name = String(src.name ?? "").trim() || "未命名词库";
  const id = opts.id ?? (String(src.id ?? "").trim() || slug(name));

  const declared = Array.isArray(src.fields) ? src.fields.map(String) : [];
  const fields = declared.length ? declared : DEFAULT_FIELDS.slice();

  const rawWords = Array.isArray(src.words) ? src.words : [];
  const entries: WordEntry[] = [];
  const seen = new Set<string>();

  for (const raw of rawWords) {
    const entry = toEntry(raw, fields);
    if (!entry) continue;
    const key = entry.word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push(entry);
  }

  if (!entries.length) {
    throw new Error(`「${name}」没有任何有效单词`);
  }

  return {
    id,
    name,
    description: src.description ? String(src.description) : undefined,
    author: src.author ? String(src.author) : undefined,
    version: src.version != null ? String(src.version) : undefined,
    fields,
    entries,
    builtin: opts.builtin,
    importedAt: opts.importedAt,
  };
}

function toEntry(raw: unknown, fields: string[]): WordEntry | null {
  const bag: Record<string, string> = {};

  if (Array.isArray(raw)) {
    fields.forEach((f, i) => (bag[f] = raw[i] != null ? String(raw[i]) : ""));
  } else if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    for (const f of fields) bag[f] = obj[f] != null ? String(obj[f]) : "";
    if (!bag.word && obj.word != null) bag.word = String(obj.word);
  } else if (typeof raw === "string") {
    bag.word = raw;
  } else {
    return null;
  }

  const word = (bag.word ?? "").trim();
  if (!word) return null;

  const pick = (k: string) => bag[k]?.trim() || undefined;
  return {
    word,
    phonetic: pick("phonetic"),
    phoneticUk: pick("phoneticUk"),
    meaning: bag.meaning?.trim() ?? "",
    example: pick("example"),
    exampleCn: pick("exampleCn"),
    detail: pick("detail"),
  };
}

/** 解析文本（json / csv / tsv / txt）为 Wordbook */
export function parseWordbookText(
  text: string,
  format: ImportFormat,
  opts: NormalizeOptions = {},
): Wordbook {
  if (format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("JSON 解析失败：文件不是合法的 JSON");
    }
    return normalizeWordbook(parsed, opts);
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) throw new Error("文件为空");

  // 纯词表：每行一个单词
  if (format === "txt") {
    return normalizeWordbook({ fields: ["word"], words: lines.map((l) => [l]) }, opts);
  }

  const sep = format === "tsv" ? "\t" : ",";
  const firstRow = splitRow(lines[0], sep);
  const HEADER_RE = /^(word|单词|词|phonetic|音标|meaning|释义|意思|example|例句|examplecn|例句译)$/i;

  if (!firstRow.some((c) => HEADER_RE.test(c))) {
    // 无表头：按列数套用默认字段
    const fields = DEFAULT_FIELDS.slice(0, Math.max(1, firstRow.length));
    return normalizeWordbook({ fields, words: lines.map((l) => splitRow(l, sep)) }, opts);
  }

  const rows = lines.slice(1).map((l) => splitRow(l, sep));
  return normalizeWordbook({ fields: firstRow, words: rows }, opts);
}

/** 按分隔符切分一行；支持双引号包裹的字段 */
function splitRow(line: string, sep: string): string[] {
  if (!line.includes('"')) return line.split(sep).map((c) => c.trim());

  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (ch === sep && !quoted) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/** 导出为开放格式 JSON 文本 */
export function serializeWordbook(wb: Wordbook): string {
  const fields = wb.fields.length ? wb.fields : DEFAULT_FIELDS.slice(0, 2);
  const words = wb.entries.map((e) =>
    fields.map((f) => (e as unknown as Record<string, string | undefined>)[f] ?? ""),
  );
  return JSON.stringify(
    {
      id: wb.id,
      name: wb.name,
      description: wb.description,
      author: wb.author,
      version: wb.version,
      fields,
      words,
    },
    null,
    2,
  );
}