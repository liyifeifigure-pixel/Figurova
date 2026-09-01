// 音标转换准确度验证：
// 从 CMUdict 生成的 IPA 与 Free Dictionary API 的权威 IPA 逐词比对，量化准确率。
//
// 用法：node scripts/verify-phonetics.mjs [样本数]
//
// 说明：英美标注习惯不同（ɒ/ɑ、ɹ/r、长音符号 ː、e/ɛ 等），
// 直接字符串比对会低估准确度，因此分两级统计：
//   1) 严格一致（含重音符号）
//   2) 归一化一致（消除英美等价差异后比音素序列）

import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { arpabetToIpa, parseCmudict } from "./lib/arpabet-to-ipa.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SAMPLE = Number(process.argv[2] || 60);

const dict = parseCmudict(readFileSync(join(__dirname, "_raw", "cmudict.dict"), "utf8"));

// 取样本：从内置词库里均匀抽，覆盖不同难度
const books = ["primary", "junior", "senior", "cet4", "cet6"];
const pool = [];
for (const b of books) {
  const j = JSON.parse(readFileSync(join(__dirname, "..", "src", "assets", "wordbooks", `${b}.json`), "utf8"));
  const wi = (j.fields || []).indexOf("word");
  const ws = (j.words || []).map((e) => (Array.isArray(e) ? e[wi] : e.word)).filter(Boolean);
  const step = Math.max(1, Math.floor(ws.length / (SAMPLE / books.length)));
  for (let i = 0; i < ws.length; i += step) pool.push(String(ws[i]).toLowerCase());
}
const words = [...new Set(pool)].filter((w) => dict.has(w)).slice(0, SAMPLE);

/**
 * 归一化：消除「英式 vs 美式」「不同词典排版习惯」造成的表面差异，
 * 只保留真正可比的音素骨架。
 *
 * 参考源（Free Dictionary）大量条目是英式标注，与 CMUdict 的美式体系
 * 存在系统性差异，若不归一会把「两边都对」误判成错误：
 *   - 非儿化：英式 flower /ˈflaʊ.ə/  vs  美式 /ˈflaʊər/
 *   - 连结符：t͡ʃ vs tʃ（纯排版）
 *   - 长音符号 ː、可选音 (ɹ)、音节点 .
 */
function normalize(ipa) {
  let s = String(ipa || "");
  s = s.replace(/[/\[\]]/g, "");
  s = s.replace(/\([^)]*\)/g, "");     // 可选音 (ɹ)
  s = s.replace(/\u0361/g, "");         // tie bar t͡ʃ → tʃ
  s = s.replace(/[ˈˌ.\s]/g, "");       // 重音符号、音节点
  s = s.replace(/ː/g, "");              // 长音符号
  // 成音节辅音展开
  s = s.replace(/n\u0329/g, "ən").replace(/l\u0329/g, "əl").replace(/m\u0329/g, "əm");
  // 字形统一
  s = s.replace(/ɹ/g, "r").replace(/ɡ/g, "g");
  // 元音等价类（英美体系差异）
  s = s.replace(/əʊ/g, "oʊ");           // 英 əʊ = 美 oʊ
  s = s.replace(/ɒ/g, "ɑ").replace(/ɔ/g, "ɑ");  // cot-caught / LOT 合并
  s = s.replace(/e(?!ɪ)/g, "ɛ");        // 英 /e/ = 美 /ɛ/（不动 eɪ）
  s = s.replace(/a(?![ɪʊ])/g, "æ");     // 英 TRAP /a/ = 美 /æ/（不动 aɪ/aʊ）
  s = s.replace(/ɜ/g, "ə").replace(/ɚ/g, "ər").replace(/ʌ/g, "ə");
  // 非儿化差异：删掉元音之后的 r（英式不发，美式发），只保留作音节首的 r
  s = s.replace(/([æɑɛəiɪoʊuʌ])r/g, "$1");
  return s;
}

async function fetchIpa(word) {
  try {
    const r = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const arr = Array.isArray(j) ? j : [];
    const p = arr[0]?.phonetic || arr[0]?.phonetics?.find((x) => x?.text)?.text;
    return p ? String(p).replace(/[/\[\]]/g, "") : null;
  } catch {
    return null;
  }
}

console.log(`验证样本：${words.length} 词（CMUdict → IPA  vs  Free Dictionary API）\n`);

let strict = 0, loose = 0, compared = 0, noRef = 0;
const diffs = [];

const CONC = 6;
let idx = 0;
const results = new Array(words.length);
async function worker() {
  while (idx < words.length) {
    const i = idx++;
    const w = words[i];
    const mine = arpabetToIpa(dict.get(w));
    const ref = await fetchIpa(w);
    results[i] = { w, mine, ref };
    await new Promise((r) => setTimeout(r, 60));
  }
}
await Promise.all(Array.from({ length: CONC }, worker));

for (const { w, mine, ref } of results) {
  if (!ref) { noRef++; continue; }
  compared++;
  const s = mine === ref;
  const l = normalize(mine) === normalize(ref);
  if (s) strict++;
  if (l) loose++;
  if (!l) diffs.push({ w, mine, ref, nm: normalize(mine), nr: normalize(ref) });
}

console.log(`可比对：${compared} 词（API 无音标 ${noRef} 词已跳过）`);
console.log(`  严格一致（含重音符号）：${strict}  (${((strict / compared) * 100).toFixed(1)}%)`);
console.log(`  归一化一致（音素骨架）：${loose}  (${((loose / compared) * 100).toFixed(1)}%)`);
console.log("");
console.log("--- 样例对照（前 15）---");
for (const { w, mine, ref } of results.filter((r) => r && r.ref).slice(0, 15)) {
  const ok = normalize(mine) === normalize(ref) ? "✓" : "✗";
  console.log(`  ${ok} ${w.padEnd(16)} 生成 /${mine}/`.padEnd(52) + ` 参考 /${ref}/`);
}
if (diffs.length) {
  console.log("");
  console.log(`--- 归一化后仍不一致（${diffs.length} 条，最多列 20）---`);
  for (const d of diffs.slice(0, 20)) {
    console.log(`  ${d.w.padEnd(16)} 生成 /${d.mine}/  参考 /${d.ref}/`);
    console.log(`  ${"".padEnd(16)}   归一 ${d.nm}  vs  ${d.nr}`);
  }
}
