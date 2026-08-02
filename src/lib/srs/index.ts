// 记忆模式注册表 —— 可插拔架构的入口。
// 新增一种记忆/排期算法：实现 SrsAlgorithm 接口，然后在这里注册即可。
// 开源用户照此 API 可自行扩展（如 Leitner、FSRS）。
import { SrsAlgorithm } from "./types";
import { Sm2Algorithm } from "./sm2";

export const algorithms: Record<string, SrsAlgorithm> = {
  sm2: new Sm2Algorithm(),
};

/** 全局默认记忆算法 id */
export const DEFAULT_ALGORITHM_ID = "sm2";

/** 按 id 取算法，未提供或缺失时回退到默认算法 */
export function getAlgorithm(id?: string): SrsAlgorithm {
  if (!id) return algorithms[DEFAULT_ALGORITHM_ID];
  return algorithms[id] ?? algorithms[DEFAULT_ALGORITHM_ID];
}

/** 列出所有已注册算法（供 UI / API 文档展示） */
export function listAlgorithms(): { id: string; name: string; description: string }[] {
  return Object.values(algorithms).map((a) => ({
    id: a.id,
    name: a.name,
    description: a.description,
  }));
}

export * from "./types";
export { Sm2Algorithm } from "./sm2";
