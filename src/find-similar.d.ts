// find-similar 的模块类型声明（该库未自带 d.ts）。
declare module "find-similar" {
  export interface FindSimilarOptions {
    /** 最大编辑距离阈值（默认 3） */
    maxScore?: number;
    /** 相似度阈值 0~1（默认 0.5） */
    criteria?: number;
    /** 前缀（默认 ''） */
    prefix?: string;
  }
  /** 在候选词列表中找出与 word 相似的词（按相似度排序） */
  export function findSimilar(
    word: string,
    candidates: readonly string[],
    options?: FindSimilarOptions,
  ): string[];
  /** 给出最像的词建议文案 */
  export function didYouMean(
    word: string,
    candidates: readonly string[],
    options?: FindSimilarOptions,
  ): string;
}
