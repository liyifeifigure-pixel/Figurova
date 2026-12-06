/**
 * 释义精简：把词库里单字段的长释义压成卡片和选项能用的短释义。
 *
 * 词库 meaning 字段的实际形态（实测 20788 条）：
 *   - 多词性用前缀分隔：`n. 政党，党派；聚会，派对 v. 参加社交聚会`
 *   - 词性内多义项用「；」分隔，义项内的近义词用「，」分隔
 *   - 方括号装变形标注：`[复数 parties]` `[meant-meant]`
 *   - 圆括号装用法说明或英文全称：`（通常与the连用）` `（Compact Disc）`
 *   - 存在「人名 / 地名」这类对学习者无意义的噪音义项
 *   - 长度从 3 字到 96 字不等
 *
 * 这里只做展示层裁剪，不改动词库数据；完整释义由调用方自行保留
 * （卡片/选项通过 title 悬停查看）。
 */

/** 词性代号；`n&v.` 这类组合形式也认 */
const POS = "(?:n|v|adj|adv|conj|prep|pron|num|art|aux|int|vt|vi|abbr|pl|det)";
/** 词性标记，必须位于串首或空白/分号之后，且后面跟空格 */
const POS_MARK = new RegExp(`(^|[\\s；;])(${POS}(?:&${POS})*\\.)(?=\\s)`, "gi");
const POS_HEAD = new RegExp(`^(${POS}(?:&${POS})*\\.)\\s*`, "i");
const BRACKET = /\[[^\]]*\]/g;
const PAREN = /[（(][^）)]*[）)]/g;
const NAME_NOISE = /人名|地名/;
const CJK = /[\u4e00-\u9fff]/;
const SENSE_SPLIT = /[；;]/;
const SUB_SPLIT = /[，,、]/;
/** 词库里常见「旅行， 旅游」这种中文标点后被塞了空格的写法 */
const CJK_GAP = /([\u4e00-\u9fff，。；、！？：])\s+(?=[\u4e00-\u9fff，。；、！？：])/g;

export interface ShortMeaning {
  /** 词性前缀（如 "n."），没有则为空串 */
  pos: string;
  /** 义项正文，不含词性前缀 */
  body: string;
  /** pos 与 body 拼好的完整释义，可直接展示 */
  text: string;
  /** 相对原文裁掉过内容，调用方应保留完整释义供悬停/展开查看 */
  truncated: boolean;
}

export interface ShortenOptions {
  /** 最多保留几个义项（词性块内）；不传表示全保留（只清噪音） */
  maxSenses?: number;
  /** 最多保留几个词性块，默认 1；卡片只留第一个词性，选项可以放宽到 2 */
  maxPos?: number;
  /** 目标字数上限，超出才继续削减；不传表示不按长度削 */
  limit?: number;
}

/** 按词性前缀切成若干段，返回每段的起止下标 */
function splitByPos(raw: string): string[] {
  const starts: number[] = [];
  POS_MARK.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = POS_MARK.exec(raw)) !== null) {
    starts.push(m.index + m[1].length);
  }
  if (!starts.length) return [raw];

  const out: string[] = [];
  for (let i = 0; i < starts.length; i++) {
    const end = i + 1 < starts.length ? starts[i + 1] : raw.length;
    out.push(raw.slice(starts[i], end).trim());
  }
  return out;
}

/** 清掉方括号/圆括号里的标注，并修掉中文标点旁被塞进来的空格 */
function stripNoise(seg: string): string {
  return seg
    .replace(BRACKET, "")
    .replace(PAREN, "")
    .replace(/\s+/g, " ")
    .replace(CJK_GAP, "$1")
    .trim();
}

/** 拆出词性前缀与义项列表 */
function parseSegment(seg: string): { pos: string; senses: string[] } {
  const head = seg.match(POS_HEAD);
  const pos = head ? head[1] : "";
  const body = head ? seg.slice(head[0].length) : seg;
  const senses = body
    .split(SENSE_SPLIT)
    .map((s) => s.trim())
    .filter(Boolean);
  return { pos, senses };
}

export function shortenMeaning(raw: string, options: ShortenOptions = {}): ShortMeaning {
  const source = String(raw || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!source) return { pos: "", body: "", text: "", truncated: false };

  const { maxSenses, maxPos = 1, limit } = options;

  // 按词性切段，取前 maxPos 段；每段剔除人名/地名与没有中文的噪音义项
  const blocks: { pos: string; senses: string[] }[] = [];
  for (const seg of splitByPos(source)) {
    const cleaned = stripNoise(seg);
    if (!cleaned) continue;
    const parsed = parseSegment(cleaned);
    const useful = parsed.senses.filter((s) => !NAME_NOISE.test(s) && CJK.test(s));
    if (!useful.length) continue;
    blocks.push({ pos: parsed.pos, senses: useful });
    if (blocks.length >= Math.max(1, maxPos)) break;
  }

  if (!blocks.length) return { pos: "", body: source, text: source, truncated: false };

  const compose = (list: { pos: string; senses: string[] }[]): ShortMeaning => {
    const kept = list.filter((b) => b.senses.length);
    const text = kept
      .map((b) => (b.pos ? `${b.pos} ${b.senses.join("；")}` : b.senses.join("；")))
      .join(" ")
      .replace(CJK_GAP, "$1");
    const head = kept[0];
    const pos = head ? head.pos : "";
    // body 只保留正文，词性前缀单独给调用方着色
    return { pos, body: pos ? text.slice(pos.length + 1) : text, text, truncated: text !== source };
  };

  const cap = typeof maxSenses === "number" ? maxSenses : Infinity;
  const clamp = (senses: string[]) => senses.slice(0, Math.max(1, Math.min(cap, senses.length)));

  // 逐级降级：先砍词性块，再砍块内义项，直到落进字数上限
  for (let n = blocks.length; n >= 1; n--) {
    const use = blocks.slice(0, n).map((b) => ({ pos: b.pos, senses: clamp(b.senses) }));
    const last = use[n - 1];
    for (let k = last.senses.length; k >= 1; k--) {
      const list = use.map((b, i) => (i === n - 1 ? { pos: b.pos, senses: b.senses.slice(0, k) } : b));
      const candidate = compose(list);
      if (!limit || candidate.text.length <= limit) return candidate;
    }
  }

  // 全砍到只剩一个义项还是超长：只留第一个义项里逗号前的部分
  return compose([{ pos: blocks[0].pos, senses: [blocks[0].senses[0].split(SUB_SPLIT)[0].trim()] }]);
}