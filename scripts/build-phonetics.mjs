// 给内置词库批量补音标（美式 + 英式双套），直接写回 src/assets/wordbooks/*.json。
//
// 数据来源与策略：
//   美式：CMUdict（卡内基梅隆发音词典，公有领域，13.5 万词条）
//         → ARPABET 转 IPA，重音按「最大起始原则」定位。覆盖率 98.8%。
//   英式：ipa-dict(en_UK) 为主 → 修正其机器标注习惯（ɐ→ə、重音位置）。覆盖率 93%。
//         缺口用「美式 IPA → 英式(RP) 规则映射」兜底 → 合计覆盖率对齐美式。
//
// 三级回退（两套音标都走同一套查找逻辑）：
//   1. 原词直接命中
//   2. 英美拼写变体（analyse→analyze、flavour→flavor …）
//   3. 形态还原（-s/-es/-ed/-ing/-ly、连字符去除）
//
// 用法：
//   node scripts/build-phonetics.mjs           写回词库
//   node scripts/build-phonetics.mjs --dry     只统计不写文件

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { arpabetToIpa, parseCmudict } from "./lib/arpabet-to-ipa.mjs";
import { cleanUkIpa, usIpaToUk } from "./lib/ipa-utils.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rawDir = join(__dirname, "_raw");
const bookDir = join(__dirname, "..", "src", "assets", "wordbooks");
const DRY = process.argv.includes("--dry");

// ---------- 载入数据源 ----------
const cmuPath = join(rawDir, "cmudict.dict");
const ukPath = join(rawDir, "ipa_en_UK.txt");
for (const [p, hint] of [[cmuPath, "cmudict.dict"], [ukPath, "ipa_en_UK.txt"]]) {
  if (!existsSync(p)) {
    console.error(`缺少数据源 ${hint}，请先下载到 scripts/_raw/`);
    process.exit(1);
  }
}

const cmu = parseCmudict(readFileSync(cmuPath, "utf8"));
console.log(`CMUdict（美式）: ${cmu.size} 词条`);

const ukDict = new Map();
for (const line of readFileSync(ukPath, "utf8").split("\n")) {
  const t = line.trim();
  if (!t) continue;
  const i = t.indexOf("\t");
  if (i < 0) continue;
  const w = t.slice(0, i).trim().toLowerCase();
  const p = t.slice(i + 1).trim();
  if (w && !ukDict.has(w)) ukDict.set(w, p);
}
console.log(`ipa-dict（英式）: ${ukDict.size} 词条`);

// ---------- 英美拼写变体 ----------
const SPELLING_RULES = [
  [/ise$/, "ize"], [/ised$/, "ized"], [/ising$/, "izing"], [/isation$/, "ization"],
  [/yse$/, "yze"], [/ysed$/, "yzed"], [/ysing$/, "yzing"],
  [/our$/, "or"], [/ours$/, "ors"], [/ourite$/, "orite"], [/ourable$/, "orable"],
  [/re$/, "er"], [/res$/, "ers"],
  [/ogue$/, "og"], [/aemia$/, "emia"], [/oeu/, "eu"], [/ae/, "e"],
  [/ll(ing|ed|er)$/, "l$1"],
];
const SPELLING_EXACT = {
  aeroplane: "airplane", gaol: "jail", maths: "math", grey: "gray",
  jewellery: "jewelry", kerb: "curb", plough: "plow", pyjamas: "pajamas",
  storey: "story", tyre: "tire", waggon: "wagon", cheque: "check",
  gramme: "gram", cigaret: "cigarette", reflexion: "reflection",
  connexion: "connection", accessary: "accessory", dependant: "dependent",
  nought: "naught", speciality: "specialty", aluminium: "aluminum",
  moustache: "mustache", programme: "program", practise: "practice",
  licence: "license", defence: "defense", offence: "offense", pretence: "pretense",
};

function spellingVariants(w) {
  const out = [];
  if (SPELLING_EXACT[w]) out.push(SPELLING_EXACT[w]);
  for (const [re, rep] of SPELLING_RULES) {
    if (re.test(w)) out.push(w.replace(re, rep));
  }
  return out;
}

/** 形态还原候选（复数/过去式/进行时/副词/连字符） */
function morphVariants(w) {
  const out = [];
  if (/ies$/.test(w)) out.push(w.slice(0, -3) + "y");
  if (/ves$/.test(w)) out.push(w.slice(0, -3) + "f", w.slice(0, -3) + "fe");
  if (/es$/.test(w)) out.push(w.slice(0, -2));
  if (/s$/.test(w)) out.push(w.slice(0, -1));
  if (/ied$/.test(w)) out.push(w.slice(0, -3) + "y");
  if (/ed$/.test(w)) out.push(w.slice(0, -2), w.slice(0, -1));
  if (/ing$/.test(w)) out.push(w.slice(0, -3), w.slice(0, -3) + "e");
  if (/ly$/.test(w)) out.push(w.slice(0, -2));
  if (/-/.test(w)) out.push(w.replace(/-/g, ""), w.replace(/-/g, " "));
  if (/ally$/.test(w)) out.push(w.slice(0, -4) + "al");
  return out;
}

/** 依次尝试：原词 → 拼写变体 → 形态还原 */
function lookupWith(word, getter) {
  const w = word.trim().toLowerCase();
  let v = getter(w);
  if (v) return { v, via: "direct" };
  for (const c of spellingVariants(w)) {
    v = getter(c);
    if (v) return { v, via: "spelling" };
  }
  for (const c of morphVariants(w)) {
    v = getter(c);
    if (v) return { v, via: "morph" };
  }
  return null;
}

const getUs = (w) => {
  const a = cmu.get(w);
  if (!a) return null;
  const ipa = arpabetToIpa(a);
  return ipa || null;
};
const getUkRaw = (w) => {
  const p = ukDict.get(w);
  if (!p) return null;
  const c = cleanUkIpa(p);
  return c || null;
};

// ---------- 逐词库处理 ----------
const BOOKS = ["primary", "junior", "senior", "cet4", "cet6", "cet4-core", "daily-core"];
const stat = {
  total: 0, usHit: 0, ukHit: 0,
  usVia: { direct: 0, spelling: 0, morph: 0 },
  ukVia: { direct: 0, spelling: 0, morph: 0, derived: 0 },
  missUs: [], missUk: [],
};

for (const id of BOOKS) {
  const file = join(bookDir, `${id}.json`);
  if (!existsSync(file)) { console.log(`  跳过 ${id}（文件不存在）`); continue; }
  const book = JSON.parse(readFileSync(file, "utf8"));
  const fields = book.fields || [];
  const wi = fields.indexOf("word");
  if (wi < 0) { console.log(`  跳过 ${id}（无 word 字段）`); continue; }

  const oldPi = fields.indexOf("phonetic");
  // 新字段顺序：word, phonetic, phoneticUk, 其余原样
  const rest = fields.filter((f) => f !== "word" && f !== "phonetic" && f !== "phoneticUk");
  const newFields = ["word", "phonetic", "phoneticUk", ...rest];

  const newWords = [];
  let bookUs = 0, bookUk = 0;

  for (const e of book.words || []) {
    const arr = Array.isArray(e);
    const word = String((arr ? e[wi] : e.word) || "").trim();
    if (!word) continue;

    // 取回原有字段值
    const getField = (name) => {
      const i = fields.indexOf(name);
      if (i < 0) return "";
      return String((arr ? e[i] : e[name]) ?? "").trim();
    };

    const existingUs = oldPi >= 0 ? getField("phonetic") : "";

    // 美式：已有则沿用（手工数据优先），否则查 CMUdict
    let us = existingUs;
    if (!us) {
      const r = lookupWith(word, getUs);
      if (r) { us = `/${r.v}/`; stat.usVia[r.via]++; }
    }

    // 英式：ipa-dict 主源 → 缺则由美式规则映射兜底
    let uk = "";
    const ru = lookupWith(word, getUkRaw);
    if (ru) {
      uk = `/${ru.v}/`;
      stat.ukVia[ru.via]++;
    } else if (us) {
      const bare = us.replace(/^\/|\/$/g, "");
      const derived = usIpaToUk(bare);
      if (derived) { uk = `/${derived}/`; stat.ukVia.derived++; }
    }

    stat.total++;
    if (us) { stat.usHit++; bookUs++; } else if (stat.missUs.length < 60) stat.missUs.push(word);
    if (uk) { stat.ukHit++; bookUk++; } else if (stat.missUk.length < 60) stat.missUk.push(word);

    newWords.push([word, us, uk, ...rest.map(getField)]);
  }

  const out = { ...book, fields: newFields, words: newWords };
  if (!DRY) writeFileSync(file, JSON.stringify(out, null, 0));

  const n = newWords.length;
  console.log(
    `  ${id.padEnd(11)} ${String(n).padStart(5)} 词  美式 ${String(bookUs).padStart(5)} (${((bookUs / n) * 100).toFixed(1)}%)  英式 ${String(bookUk).padStart(5)} (${((bookUk / n) * 100).toFixed(1)}%)`,
  );
}

console.log("");
console.log(`总计 ${stat.total} 词`);
console.log(`  美式命中 ${stat.usHit} (${((stat.usHit / stat.total) * 100).toFixed(2)}%)  ` +
  `[直接 ${stat.usVia.direct} / 拼写变体 ${stat.usVia.spelling} / 形态还原 ${stat.usVia.morph}]`);
console.log(`  英式命中 ${stat.ukHit} (${((stat.ukHit / stat.total) * 100).toFixed(2)}%)  ` +
  `[直接 ${stat.ukVia.direct} / 拼写变体 ${stat.ukVia.spelling} / 形态还原 ${stat.ukVia.morph} / 美式推导 ${stat.ukVia.derived}]`);
if (stat.missUs.length) console.log(`  美式仍缺样例: ${stat.missUs.slice(0, 30).join(", ")}`);
if (stat.missUk.length) console.log(`  英式仍缺样例: ${stat.missUk.slice(0, 30).join(", ")}`);
console.log(DRY ? "\n(--dry 模式，未写文件)" : "\n已写回词库 JSON。");
