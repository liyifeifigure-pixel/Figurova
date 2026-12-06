/**
 * 挑战的分组与出题逻辑，全是纯函数。
 *
 * 分组用带种子的伪随机：同一个 seed 必然切出同一批分组，所以「第 N 组」
 * 落库之后每次打开都是同一批词，重新分组换 seed 即可。
 * 出题顺序与选项顺序不落库：答题页每次进入时抽新种子重排，同一个组每次进去都是新的顺序。
 */

import { shortenMeaning, type ShortenOptions } from "@/lib/meaning";
import { wordKey, type ChallengeGroup, type WordEntry } from "@/lib/types";

/**
 * 选项用的释义口径：比单词卡宽松 —— 卡片只留第一个词性，选项多留一个词性块，
 * 字数上限放宽到 20，这样选项不至于短得只剩一个近义词。上限压在 20 是为了
 * 横版四列在最窄窗口（900px，每列约 183px）加上判定图标后仍然稳稳两行放得下。
 */
const OPTION_MEANING: ShortenOptions = { maxPos: 2, maxSenses: 2, limit: 20 };

/** mulberry32：32 位种子的小型 PRNG，够用且无依赖 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates，用给定的 rnd 洗牌（不改原数组） */
export function shuffle<T>(list: readonly T[], rnd: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 挑战可用的词条：没有可用释义的（缺释义）排除掉，
 * 同词形只留第一条 —— 与「一个词全局只学一次」的口径一致。
 */
export function challengePool(entries: readonly WordEntry[]): WordEntry[] {
  const seen = new Set<string>();
  const out: WordEntry[] = [];
  for (const e of entries) {
    const k = wordKey(e.word);
    if (!k || seen.has(k)) continue;
    if (!shortenMeaning(e.meaning).text) continue;
    seen.add(k);
    out.push(e);
  }
  return out;
}

/** 打乱后按 size 切组；最后一组可能不满 */
export function splitGroups(keys: readonly string[], size: number, seed: number): string[][] {
  const step = Math.max(1, Math.floor(size));
  const arr = shuffle(keys, mulberry32(seed));
  const out: string[][] = [];
  for (let i = 0; i < arr.length; i += step) out.push(arr.slice(i, i + step));
  return out;
}

/**
 * 重切分组：已完成的分组原样冻结在前面，只把剩下的词按新词数重切。
 * 用户做到一半再改词数（或点重新分组）时，做过的组不会被打散。
 */
export function regroup(
  existing: readonly ChallengeGroup[],
  pool: readonly string[],
  size: number,
  seed: number,
): ChallengeGroup[] {
  const frozen = existing.filter((g) => g.done);

  const taken = new Set<string>();
  for (const g of frozen) for (const k of g.keys) taken.add(k);

  const rest = pool.filter((k) => !taken.has(k));
  return [...frozen, ...splitGroups(rest, size, seed).map((keys) => ({ keys, done: false }))];
}

export interface QuizOption {
  id: string;
  /** 词性前缀，如 "n."，没有则为空串 */
  pos: string;
  /** 义项正文 */
  label: string;
  correct: boolean;
}

export const OPTION_COUNT = 4;

/**
 * 每题一个派生种子。同一个分组、同一轮种子下的同一题永远出同一批选项，
 * 组件重渲染不会让选项跳位；换一轮种子（重新进答题页）则整批重排。
 */
export function quizSeed(base: number, groupIndex: number, questionIndex: number): number {
  return (
    base ^
    Math.imul(groupIndex + 1, 0x9e3779b1) ^
    Math.imul(questionIndex + 1, 0x85ebca6b)
  ) >>> 0;
}

/**
 * 给一个词出 4 个选项：1 个正确释义 + 3 个干扰释义。
 *
 * 干扰项按优先级取：
 *   1. 一个形近词（拼写只差一两个字母）—— 英汉双向记忆里最容易串的就是这批，
 *      即使中文释义差得远，也要把词形和释义对应准；
 *   2. 同词性的随机词 —— 否则正确答案常是四个选项里唯一带 v./n. 的那个，光看前缀就能选对；
 *   3. 剩下名额用任意词性补足。
 *
 * 干扰项从整本词库取而不是只从当前这一组取：一组的词太少，取不满 3 个不同的释义。
 * 释义完全相同（精简后文本一致）的干扰项会被剔掉，否则会出现两个正确答案。
 */
export function buildQuizOptions(
  correct: WordEntry,
  pool: readonly WordEntry[],
  seed: number,
  similar: Readonly<Record<string, readonly string[]>> = {},
  count = OPTION_COUNT,
): QuizOption[] {
  const right = shortenMeaning(correct.meaning, OPTION_MEANING);
  const key = wordKey(correct.word);
  const rnd = mulberry32(seed);
  const used = new Set([right.text]);
  const wrong: { pos: string; label: string }[] = [];

  // 形近干扰只留 1 个：同词性优先，没有同词性的再退而求其次
  const neighborKeys = new Set(similar[key] ?? []);
  if (neighborKeys.size) {
    const candidates: { pos: string; label: string; text: string }[] = [];
    const seen = new Set<string>();
    for (const e of pool) {
      if (!neighborKeys.has(wordKey(e.word))) continue;
      const s = shortenMeaning(e.meaning, OPTION_MEANING);
      if (!s.text || used.has(s.text) || seen.has(s.text)) continue;
      seen.add(s.text);
      candidates.push({ pos: s.pos, label: s.body, text: s.text });
    }
    const pick =
      shuffle(
        candidates.filter((c) => c.pos === right.pos),
        rnd,
      )[0] ?? shuffle(candidates, rnd)[0];
    if (pick) {
      used.add(pick.text);
      wrong.push({ pos: pick.pos, label: pick.label });
    }
  }

  const shuffled = shuffle(pool, rnd);
  // 先补同词性，再放宽到任意词性
  for (const samePos of [true, false]) {
    for (const e of shuffled) {
      if (wrong.length >= count - 1) break;
      if (wordKey(e.word) === key) continue;
      const s = shortenMeaning(e.meaning, OPTION_MEANING);
      if (!s.text || used.has(s.text)) continue;
      if (samePos && s.pos !== right.pos) continue;
      used.add(s.text);
      wrong.push({ pos: s.pos, label: s.body });
    }
    if (wrong.length >= count - 1) break;
  }

  const options: { pos: string; label: string; correct: boolean }[] = [
    { pos: right.pos, label: right.body, correct: true },
    ...wrong.map((w) => ({ ...w, correct: false })),
  ];

  return shuffle(options, rnd).map((o, i) => ({ id: `o${i}`, ...o }));
}
