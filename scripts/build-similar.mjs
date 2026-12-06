#!/usr/bin/env node
/**
 * 生成形近词索引：public/wordbooks/similar.json
 *
 * 形近 = 词形上只差一两个字符。做法：
 *   1. 用「删除签名」建倒排表拿候选对（对称、O(词长^d)）；
 *   2. 用 Damerau 距离（OSA）复核 —— 删除签名会带出更远的假阳性
 *      （如 abcd / bcde 共享 bcd，但实际差两位）；
 *   3. 剔掉屈折/派生形式（words、national 这类不算形近词）；
 *   4. 按「距离近 > 同词库 > 同长度 > 词库顺序」排序，每词最多留 MAX_NEIGHBORS 个；
 *   5. 叠加一份经典易混词表，补上算法抓不到的经典对。
 *
 * 只处理 word 类词库，跳过公式库；按字母体系（拉丁/西里尔）分开计算，
 * 避免英语词和俄语词互相误配。
 *
 * 用法：node scripts/build-similar.mjs [--dist=2] [--minlen=4] [--max=4]
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "public", "wordbooks");

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? Number(hit.split("=")[1]) : fallback;
};

/** 允许的最大编辑距离 */
const MAX_DIST = arg("dist", 2);
/** 低于这个长度不做：短词邻居太多，全是噪声 */
const MIN_LEN = arg("minlen", 4);
/** 每个词最多留几个形近词 */
const MAX_NEIGHBORS = arg("max", 4);
/** 倒排桶超过这个大小说明没有区分度，跳过 */
const BUCKET_CAP = 240;

/** 经典易混词对，补算法盲区；只在两个词都在词库里时才生效 */
const CONFUSABLE_PAIRS = `
accept/except  access/excess  adapt/adopt  adopt/adept  advice/advise
affect/effect  aloud/allowed  altar/alter  angel/angle  assure/ensure
attribute/contribute  beside/besides  born/borne  breath/breathe
canvas/canvass  capital/capitol  censor/censure  chord/cord  cite/site
cloth/clothe  coarse/course  command/commend  complement/compliment
confidant/confident  conscious/conscientious  continual/continuous
council/counsel  credible/credulous  dairy/diary  decent/descent
deprecate/depreciate  desert/dessert  detract/distract  device/devise
discreet/discrete  dual/duel  elicit/illicit  eminent/imminent
emigrate/immigrate  envelop/envelope  expand/expend  fair/fare
farther/further  flare/flair  flaunt/flout  formally/formerly
forth/fourth  founder/flounder  gauge/gouge  hear/here  historic/historical
hole/whole  human/humane  illusion/allusion  ingenious/ingenuous
later/latter  lead/led  lessen/lesson  lightening/lightning  lose/loose
marshal/martial  miner/minor  moral/morale  ordinance/ordnance
palate/palette  passed/past  peace/piece  persecute/prosecute
personal/personnel  precede/proceed  prescribe/proscribe  principal/principle
quiet/quite  regretful/regrettable  reluctant/reticent  respectful/respectively
rise/raise  role/roll  sensible/sensitive  simple/simplistic
stationary/stationery  statue/stature  straight/strait  than/then
their/there  thorough/through  tortuous/torturous  tract/track
vain/vein  wander/wonder  waver/waiver  weather/whether  wreath/wreathe
yoke/yolk
`
  .trim()
  .split(/\s+/)
  .map((p) => p.split("/"));

/** 屈折与派生后缀：nation→national、word→words 这类是同一个词的变形，不是形近词 */
const DERIVED_SUFFIXES = [
  "s", "es", "ed", "d", "ing", "ly", "er", "est", "or", "ist", "ism",
  "ness", "ment", "al", "ial", "ic", "ical", "ive", "ous", "ful", "less",
  "able", "ible", "tion", "sion", "ance", "ence", "ent", "ant",
];

const isLatin = (w) => /^[a-z][a-z'’-]*$/.test(w);
const isCyrillic = (w) => /^[а-яё][а-яё'’-]*$/.test(w);

/** Damerau 距离（最优字符串对齐），超过 max 提前返回 max+1 */
function osa(a, b, max) {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;

  let prev2 = null;
  let prev = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[lb];
}

function isDerived(a, b) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  // 词干要去掉结尾的 e，才能认出 announce → announcer 这类
  const stems = short.endsWith("e") ? [short, short.slice(0, -1)] : [short];
  return DERIVED_SUFFIXES.some((suf) => stems.some((stem) => long === stem + suf));
}

function collectWords(books) {
  /** @type {Map<string, {word: string, books: Set<string>, order: number}>} */
  const words = new Map();
  books.forEach(({ file, book }, index) => {
    const wi = book.fields.indexOf("word");
    if (wi < 0) return;
    for (const row of book.words) {
      const raw = String(row[wi] ?? "").trim().toLowerCase();
      if (raw.length < MIN_LEN) continue;
      if (!isLatin(raw) && !isCyrillic(raw)) continue;
      const hit = words.get(raw);
      if (hit) hit.books.add(file);
      else words.set(raw, { word: raw, books: new Set([file]), order: index });
    }
  });
  return words;
}

/** 删除签名倒排表：keys(w) = 删 0..MAX_DIST 个字符的全部结果 */
function buildNeighbors(words) {
  /** @type {Map<string, string[]>} */
  const buckets = new Map();
  for (const w of words.keys()) {
    const keys = new Set([w]);
    let frontier = [w];
    for (let d = 0; d < MAX_DIST; d++) {
      const next = [];
      for (const s of frontier) {
        for (let p = 0; p < s.length; p++) {
          const v = s.slice(0, p) + s.slice(p + 1);
          if (!keys.has(v)) {
            keys.add(v);
            next.push(v);
          }
        }
      }
      frontier = next;
    }
    for (const k of keys) {
      const list = buckets.get(k);
      if (list) list.push(w);
      else buckets.set(k, [w]);
    }
  }

  /** @type {Map<string, Map<string, number>>} */
  const pairs = new Map();
  const link = (a, b, dist) => {
    let set = pairs.get(a);
    if (!set) pairs.set(a, (set = new Map()));
    const prev = set.get(b);
    if (prev === undefined || dist < prev) set.set(b, dist);
  };

  for (const list of buckets.values()) {
    if (list.length < 2 || list.length > BUCKET_CAP) continue;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a === b || isDerived(a, b)) continue;
        const d = osa(a, b, MAX_DIST);
        if (d > MAX_DIST) continue;
        link(a, b, d);
        link(b, a, d);
      }
    }
  }
  return pairs;
}

async function main() {
  const manifest = JSON.parse(await readFile(join(DIR, "index.json"), "utf8"));

  const books = [];
  for (const file of manifest.files) {
    const book = JSON.parse(await readFile(join(DIR, file), "utf8"));
    if (book.kind === "formula" || (book.fields ?? []).includes("formula")) continue;
    books.push({ file, book });
  }

  const words = collectWords(books);
  const pairs = buildNeighbors(words);

  // 经典易混词对：两个词都在库里才生效，且优先级最高
  const forced = new Map();
  const addForced = (a, b) => {
    if (!words.has(a) || !words.has(b) || a === b) return;
    if (!forced.has(a)) forced.set(a, []);
    if (!forced.has(b)) forced.set(b, []);
    forced.get(a).push(b);
    forced.get(b).push(a);
  };
  for (const [a, b] of CONFUSABLE_PAIRS) addForced(a, b);

  /** 排序权重：距离近 > 同词库 > 同长度 > 词库顺序（更基础的先） > 字母序 */
  const rank = (from, to, dist) => {
    const fa = words.get(from);
    const fb = words.get(to);
    const sameBook = [...fb.books].some((x) => fa.books.has(x)) ? 0 : 1;
    const sameLen = from.length === to.length ? 0 : 1;
    return [dist, sameBook, sameLen, Math.min(fb.order, fa.order), to];
  };

  const out = {};
  let linked = 0;
  const allKeys = new Set([...pairs.keys(), ...forced.keys()]);
  for (const word of allKeys) {
    const manual = forced.get(word) ?? [];
    const auto = [...(pairs.get(word) ?? [])]
      .filter(([n]) => !manual.includes(n))
      .sort((x, y) => {
        const sx = rank(word, x[0], x[1]);
        const sy = rank(word, y[0], y[1]);
        for (let i = 0; i < 4; i++) if (sx[i] !== sy[i]) return sx[i] < sy[i] ? -1 : 1;
        return sx[4] < sy[4] ? -1 : 1;
      })
      .map(([n]) => n);
    const list = [...manual, ...auto].slice(0, MAX_NEIGHBORS);
    if (!list.length) continue;
    out[word] = list;
    linked += list.length;
  }

  const json = JSON.stringify({ v: 1, map: out });
  await writeFile(join(DIR, "similar.json"), json + "\n", "utf8");

  const covered = Object.keys(out).length;
  console.log(
    `dist=${MAX_DIST} minlen=${MIN_LEN} max=${MAX_NEIGHBORS}  →  ` +
      `词表 ${words.size}，有形近词 ${covered}（${((covered / words.size) * 100).toFixed(1)}%），` +
      `关系 ${linked}，文件 ${(json.length / 1024).toFixed(1)} KB`,
  );
}

await main();