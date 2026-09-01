// ARPABET（CMU 发音词典格式）→ IPA 音标转换。
//
// CMUdict 存的是机读格式，例如 abandon = "AH0 B AE1 N D AH0 N"，
// 需要转成人读的 /əˈbændən/。两件事：
//   1) 音素逐个映射到 IPA 符号；
//   2) 把重音符号 ˈ/ˌ 放到「音节起点」而不是元音前 —— 这一步是准确度的关键。
//      例：instruct = IH0 N S T R AH1 K T
//        放元音前 → ɪnstɹˈʌkt（错）
//        放音节起点 → ɪnˈstrʌkt（对）
//      音节起点用「最大起始原则 + 合法 onset 检查」确定。

/** ARPABET 元音（不含重音数字） */
const VOWELS = new Set([
  "AA", "AE", "AH", "AO", "AW", "AY",
  "EH", "ER", "EY", "IH", "IY",
  "OW", "OY", "UH", "UW",
]);

/** 元音 → IPA（美式）。AH 与 ER 依重音分化，单独处理。 */
const VOWEL_IPA = {
  AA: "ɑ", AE: "æ", AO: "ɔ", AW: "aʊ", AY: "aɪ",
  EH: "ɛ", EY: "eɪ", IH: "ɪ", IY: "i",
  OW: "oʊ", OY: "ɔɪ", UH: "ʊ", UW: "u",
};

/** 辅音 → IPA */
const CONSONANT_IPA = {
  B: "b", CH: "tʃ", D: "d", DH: "ð", F: "f", G: "ɡ", HH: "h",
  JH: "dʒ", K: "k", L: "l", M: "m", N: "n", NG: "ŋ", P: "p",
  R: "r", S: "s", SH: "ʃ", T: "t", TH: "θ", V: "v", W: "w",
  Y: "j", Z: "z", ZH: "ʒ",
};

/** 合法双辅音 onset（英语音位规则） */
const ONSET2 = new Set([
  // s + 清辅音/鼻音/流音/滑音
  "S P", "S T", "S K", "S F", "S M", "S N", "S L", "S W", "S Y",
  // 阻塞音 + 流音
  "P L", "P R", "B L", "B R",
  "T R", "D R", "T W", "D W",
  "K L", "K R", "K W", "G L", "G R", "G W",
  "F L", "F R", "TH R", "TH W", "SH R", "V R",
  // 辅音 + j（如 cute K Y UW1、music M Y UW1）
  "P Y", "B Y", "T Y", "D Y", "K Y", "G Y", "F Y", "V Y",
  "M Y", "N Y", "L Y", "HH Y", "TH Y", "S Y", "Z Y",
  // 其它
  "HH W",
]);

/** 合法三辅音 onset：s + 清塞音 + 流音/滑音 */
const ONSET3 = new Set([
  "S P L", "S P R", "S P Y", "S T R", "S T Y",
  "S K L", "S K R", "S K W", "S K Y",
]);

/** 判断一组辅音能否作为一个音节的起始辅音簇 */
function isLegalOnset(cons) {
  if (cons.length === 0) return true;
  if (cons.length === 1) return cons[0] !== "NG"; // ŋ 不能作音节首
  if (cons.length === 2) return ONSET2.has(cons.join(" "));
  if (cons.length === 3) return ONSET3.has(cons.join(" "));
  return false;
}

/**
 * 把 ARPABET 音素串转为 IPA。
 * @param {string} arpa 例如 "AH0 B AE1 N D AH0 N"
 * @returns {string} 例如 "əˈbændən"（不含首尾斜杠）
 */
export function arpabetToIpa(arpa) {
  const raw = String(arpa || "").trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (!raw.length) return "";

  // 拆出音素本体与重音等级
  const phones = raw.map((p) => {
    const m = p.match(/^([A-Z]+)([0-2])?$/);
    if (!m) return null;
    return { base: m[1], stress: m[2] ? Number(m[2]) : null };
  });
  if (phones.some((p) => !p)) return "";

  // 音素 → IPA 符号
  const sym = phones.map((p) => {
    if (VOWELS.has(p.base)) {
      if (p.base === "AH") return p.stress === 0 ? "ə" : "ʌ";
      if (p.base === "ER") return p.stress === 0 ? "ər" : "ɜr";
      return VOWEL_IPA[p.base] || "";
    }
    return CONSONANT_IPA[p.base] || "";
  });

  // 找出需要标重音的元音下标（1=主重音 ˈ，2=次重音 ˌ）
  const marks = new Map();
  const vowelIdx = [];
  phones.forEach((p, i) => {
    if (VOWELS.has(p.base)) {
      vowelIdx.push(i);
      if (p.stress === 1) marks.set(i, "ˈ");
      else if (p.stress === 2) marks.set(i, "ˌ");
    }
  });
  // 单音节词不标重音（词典惯例：/kæt/ 而非 /ˈkæt/）
  if (vowelIdx.length <= 1) return sym.join("");

  // 对每个带重音的元音，用「最大起始原则」回溯确定音节起点
  const insertAt = new Map();
  for (const [vi, mark] of marks) {
    // 收集该元音前、上一个元音之后的连续辅音
    let start = vi;
    while (start - 1 >= 0 && !VOWELS.has(phones[start - 1].base)) start--;
    const cluster = phones.slice(start, vi).map((p) => p.base);

    // 从最长开始试，取「合法且尽量长」的后缀作为 onset
    let onsetLen = 0;
    for (let len = Math.min(3, cluster.length); len >= 1; len--) {
      if (isLegalOnset(cluster.slice(cluster.length - len))) { onsetLen = len; break; }
    }
    // 词首音节：整个辅音簇都归它（词首本来就没有前一个音节可分）
    const pos = start === 0 ? 0 : vi - onsetLen;
    insertAt.set(pos, mark);
  }

  let out = "";
  for (let i = 0; i < sym.length; i++) {
    if (insertAt.has(i)) out += insertAt.get(i);
    out += sym[i];
  }
  return out;
}

/** 解析 cmudict.dict 为 Map<word, arpabet>（只保留首选发音） */
export function parseCmudict(text) {
  const dict = new Map();
  for (const line of String(text).split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith(";;;")) continue;
    const sp = t.indexOf(" ");
    if (sp < 0) continue;
    let w = t.slice(0, sp);
    const ph = t.slice(sp + 1).replace(/#.*$/, "").trim();
    const alt = w.match(/^(.+)\(\d+\)$/);
    if (alt) w = alt[1]; // abandon(2) 之类的备选读音，只留首选
    if (!dict.has(w)) dict.set(w, ph);
  }
  return dict;
}
