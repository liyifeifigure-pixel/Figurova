// 把 scripts/_raw 下的分级词库源文件转成 Fiwords 内置词库 JSON。
// - 初中/高中/四级/六级：iamsail 的 word<TAB>释义（释义已带词性）
// - 小学：ymyao27o 仅单词列表，用 MyMemory 翻译 API 补中文释义（带本地缓存）
// 产物写入 src/assets/wordbooks/，形状与 cet4-core.json 一致。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rawDir = join(__dirname, "_raw");
const outDir = join(__dirname, "..", "src", "assets", "wordbooks");
mkdirSync(outDir, { recursive: true });

// ---- 小学释义翻译（MyMemory，带缓存 + 限流 + 配额保护） ----
const CACHE_FILE = join(rawDir, "primary.cache.json");
let cache = {};
if (existsSync(CACHE_FILE)) {
  try { cache = JSON.parse(readFileSync(CACHE_FILE, "utf8")); } catch {}
}
let quotaHit = false;
async function translate(word) {
  if (cache[word] !== undefined) return cache[word];
  if (quotaHit) { cache[word] = ""; return ""; }
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=en|zh-CN`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    const j = await r.json();
    const t = j?.responseData?.translatedText;
    let meaning = (typeof t === "string" && t && !/MYMEMORY WARNING|QUOTA|TRY AGAIN|YOU EXCEEDED/i.test(t)) ? t.trim() : "";
    if (!meaning && Array.isArray(j?.matches) && j.matches.length) {
      const m = j.matches.find((x) => x?.translation && !/MYMEMORY WARNING|QUOTA|TRY AGAIN/i.test(x.translation));
      if (m) meaning = String(m.translation).trim();
    }
    if (meaning) {
      cache[word] = meaning;
    } else {
      cache[word] = "";
      if (/QUOTA|EXCEEDED|TRY AGAIN/i.test(t || "")) quotaHit = true;
    }
  } catch {
    cache[word] = "";
  }
  try { writeFileSync(CACHE_FILE, JSON.stringify(cache)); } catch {}
  return cache[word];
}
async function translateAll(words) {
  const out = new Array(words.length);
  const CONC = 4;
  let idx = 0;
  async function worker() {
    while (idx < words.length) {
      const i = idx++;
      out[i] = await translate(words[i]);
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  return out;
}

// ---- 解析 word<TAB>释义 ----
function parseTab(file) {
  const lines = readFileSync(join(rawDir, file), "utf8").split(/\r?\n/);
  const seen = new Set();
  const entries = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    const i = t.indexOf("\t");
    const word = (i >= 0 ? t.slice(0, i) : t).trim();
    const meaning = (i >= 0 ? t.slice(i + 1) : "").trim();
    if (!word) continue;
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push([word, meaning]);
  }
  return entries;
}

function writeBook(id, name, description, entries) {
  const book = { id, name, description, fields: ["word", "meaning"], words: entries };
  writeFileSync(join(outDir, `${id}.json`), JSON.stringify(book, null, 0));
  console.log(`  ${id}.json  ->  ${entries.length} 词`);
}

console.log("解析 初中/高中/四级/六级 ...");
const junior = parseTab("junior.txt");
const senior = parseTab("senior.txt");
const cet4 = parseTab("cet4.txt");
const cet6 = parseTab("cet6.txt");

console.log("翻译小学释义（463 词，MyMemory）...");
const pwords = [...new Set(readFileSync(join(rawDir, "primary.txt"), "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean))];
const pmeanings = await translateAll(pwords);
const primary = pwords.map((w, i) => [w, pmeanings[i] || ""]);
const missCount = pmeanings.filter((m) => !m).length;
console.log(`  小学翻译完成，缺失释义 ${missCount} 个`);

console.log("写出内置词库 JSON ...");
writeBook("primary", "小学英语", "小学英语课标基础词汇（释义由机器翻译生成，可在查词中校正）", primary);
writeBook("junior", "初中英语", "初中英语课标词汇（约 3200 词）", junior);
writeBook("senior", "高中英语", "高中英语课标词汇（约 6000 词）", senior);
writeBook("cet4", "大学英语四级", "大学英语四级考试大纲词汇（约 7500 词）", cet4);
writeBook("cet6", "大学英语六级", "大学英语六级考试大纲词汇（约 5600 词）", cet6);
console.log("完成。");
