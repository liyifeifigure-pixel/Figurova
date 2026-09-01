// IPA 字符串处理工具：音素切分、重音位置修正、美式 → 英式(RP) 规则映射。
//
// 背景：
// 1) ipa-dict(en_UK) 是 eSpeak 机器生成的，有两个系统性毛病：
//    - 用 ɐ 代替弱读 ə（abandon 标成 /ɐbˈændən/，标准是 /əˈbændən/）
//    - 重音符号放在「重音元音正前方」而非「音节起点」（water 标成 /wˈɔːtɐ/，标准是 /ˈwɔːtə/）
//    这两点都能用规则修正。
// 2) 该词典还缺 533 个词（flower、project、contract 等常见词），
//    缺口用「CMUdict 美式 → 英式规则映射」兜底。

/** IPA 元音符号（含双元音首字符判断用） */
const V = "iɪeɛæaɑɒɔoʊuʌəɜɐ";

/** 多字符音素（必须整体识别，否则切分会错） */
const DIGRAPHS = [
  "t͡ʃ", "d͡ʒ", "tʃ", "dʒ",
  "aɪ", "aʊ", "eɪ", "oʊ", "əʊ", "ɔɪ", "ɪə", "eə", "ɛə", "ʊə", "ɑɪ", "ɔː", "ɑː", "ɜː", "iː", "uː", "ɔə",
];

/**
 * 把 IPA 串切成音素序列（重音符号单独成项）。
 * 长音符号 ː 跟随前一个元音；变音符号并入前一音素。
 */
export function splitIpa(ipa) {
  const s = String(ipa || "").replace(/[/\[\]]/g, "");
  const out = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "ˈ" || ch === "ˌ") { out.push({ t: "stress", v: ch }); i++; continue; }
    if (ch === "." || ch === " ") { i++; continue; }
    // 先尝试多字符音素
    let matched = null;
    for (const d of DIGRAPHS) {
      if (s.startsWith(d, i)) { matched = d; break; }
    }
    let unit = matched || ch;
    i += unit.length;
    // 吸收后随的长音符号与变音符号
    while (i < s.length && /[ːˑ̩̯̃ʰ\u0329\u0303\u032F]/.test(s[i])) { unit += s[i]; i++; }
    const isVowel = V.includes(unit[0]);
    out.push({ t: isVowel ? "v" : "c", v: unit });
  }
  return out;
}

/** 合法双辅音 onset（IPA 符号） */
const ONSET2_IPA = new Set([
  "sp", "st", "sk", "sf", "sm", "sn", "sl", "sw", "sj",
  "pl", "pr", "bl", "br", "tr", "dr", "tw", "dw",
  "kl", "kr", "kw", "ɡl", "ɡr", "gl", "gr", "gw",
  "fl", "fr", "θr", "θw", "ʃr", "vr",
  "pj", "bj", "tj", "dj", "kj", "ɡj", "gj", "fj", "vj",
  "mj", "nj", "lj", "hj", "θj", "sj", "zj", "hw",
]);
const ONSET3_IPA = new Set(["spl", "spr", "spj", "str", "stj", "skl", "skr", "skw", "skj"]);

function legalOnsetIpa(cons) {
  if (cons.length === 0) return true;
  if (cons.length === 1) return cons[0] !== "ŋ";
  const key = cons.join("");
  if (cons.length === 2) return ONSET2_IPA.has(key);
  if (cons.length === 3) return ONSET3_IPA.has(key);
  return false;
}

/**
 * 修正重音符号位置：eSpeak 把 ˈ 放在重音元音正前，
 * 标准词典放在音节起点。用最大起始原则把它前移。
 *   /wˈɔːtɐ/ → /ˈwɔːtɐ/
 *   /ɐbˈændən/ → /ɐˈbændən/
 */
export function fixStressPosition(ipa) {
  const units = splitIpa(ipa);
  if (!units.length) return "";

  // 拆出「纯音素序列」与「重音标记挂在哪个音素前」
  const phones = [];
  const stressAt = new Map(); // phoneIndex -> mark
  for (const u of units) {
    if (u.t === "stress") { stressAt.set(phones.length, u.v); continue; }
    phones.push(u);
  }
  if (!phones.length) return "";

  const vowelCount = phones.filter((p) => p.t === "v").length;
  // 单音节：不标重音（词典惯例）
  if (vowelCount <= 1) return phones.map((p) => p.v).join("");

  const moved = new Map();
  for (const [pos, mark] of stressAt) {
    // 找到该标记之后的第一个元音
    let vi = pos;
    while (vi < phones.length && phones[vi].t !== "v") vi++;
    if (vi >= phones.length) continue;
    // 回溯该元音前的连续辅音
    let start = vi;
    while (start - 1 >= 0 && phones[start - 1].t === "c") start--;
    const cluster = phones.slice(start, vi).map((p) => p.v);
    let onsetLen = 0;
    for (let len = Math.min(3, cluster.length); len >= 1; len--) {
      if (legalOnsetIpa(cluster.slice(cluster.length - len))) { onsetLen = len; break; }
    }
    const target = start === 0 ? 0 : vi - onsetLen;
    moved.set(target, mark);
  }

  let out = "";
  for (let i = 0; i < phones.length; i++) {
    if (moved.has(i)) out += moved.get(i);
    out += phones[i].v;
  }
  return out;
}

/**
 * 清理 ipa-dict(en_UK) 的机器标注习惯，向标准英式词典靠拢。
 */
export function cleanUkIpa(ipa) {
  let s = String(ipa || "").replace(/[/\[\]]/g, "").trim();
  if (!s) return "";
  s = s.split(",")[0].trim();          // 多读音只取第一个
  s = s.replace(/\u0361/g, "");         // 去 tie bar：t͡ʃ → tʃ
  s = fixStressPosition(s);             // 重音符号移到音节起点
  s = s.replace(/ɐ/g, "ə");             // eSpeak 的 ɐ 实为弱读 schwa
  s = s.replace(/ɚ/g, "ə").replace(/ɝ/g, "ɜː");
  s = s.replace(/ɹ/g, "r");
  s = s.replace(/ɡ/g, "ɡ");
  return s;
}

/**
 * 美式 IPA → 英式(RP) IPA 的系统性规则映射。
 * 用于 ipa-dict 缺词时兜底 —— 覆盖 r 音化、元音音值、长音符号三类差异。
 * 注意：无法处理「词汇性」英美差异（schedule / tomato 等），那类由 ipa-dict 主源覆盖。
 */
export function usIpaToUk(us) {
  const units = splitIpa(us);
  if (!units.length) return "";

  const out = [];
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.t === "stress") { out.push(u.v); continue; }

    if (u.t === "v") {
      let v = u.v;
      // 后面紧跟 r 且 r 不作下一音节 onset（即 r 后不是元音）→ r 音化元音
      const next = units[i + 1];
      const after = units[i + 2];
      const rColored = next && next.t === "c" && next.v === "r" && !(after && after.t === "v");
      if (rColored) {
        const map = {
          "ɑ": "ɑː", "ɔ": "ɔː", "ɜ": "ɜː", "ə": "ə",
          "ɛ": "eə", "ɪ": "ɪə", "ʊ": "ʊə", "i": "ɪə", "u": "ʊə", "æ": "ɑː", "ʌ": "ɜː",
        };
        out.push(map[v] || v);
        i++; // 吞掉 r（英式非儿化）
        continue;
      }
      // 非 r 音化的元音音值映射
      const plain = {
        "ɑ": "ɒ",     // LOT: not /nɑt/ → /nɒt/
        "ɔ": "ɔː",    // THOUGHT
        "oʊ": "əʊ",   // GOAT
        "u": "uː",    // GOOSE
        "i": "iː",    // FLEECE
      };
      out.push(plain[v] || v);
      continue;
    }
    out.push(u.v);
  }
  let s = out.join("");
  // 词尾裸 r 删除（非儿化），如 /kɑːr/ → /kɑː/
  s = s.replace(/r$/, "");
  // 避免出现 ɑːr 之类残留
  s = s.replace(/([ɑɔɜ]ː)r(?![iɪeɛæaɑɒɔoʊuʌə])/g, "$1");
  return s;
}
