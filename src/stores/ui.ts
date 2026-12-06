import { create } from "zustand";

/**
 * 顶栏副标题。外壳拿不到路由里的上下文，只能由页面把当前语境推给它 ——
 * 比如挑战页把正在挑战的词库名写进来，挂载时写入、卸载时清掉。
 */
interface UiState {
  headerHint: string | null;
  setHeaderHint: (hint: string | null) => void;
}

export const useUi = create<UiState>((set) => ({
  headerHint: null,
  setHeaderHint: (headerHint) => set({ headerHint }),
}));
