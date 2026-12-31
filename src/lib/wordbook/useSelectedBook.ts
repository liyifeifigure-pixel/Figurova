import { useEffect, useState } from "react";
import type { Wordbook } from "@/lib/types";
import { useWordbooks } from "@/stores/wordbooks";

/** 页面只持有当前选中的一本，切换时忽略旧请求。 */
export function useSelectedBook(id: string) {
  const init = useWordbooks(s => s.init);
  const load = useWordbooks(s => s.loadBook);
  const [result, setResult] = useState<{ id: string; book?: Wordbook; error?: string }>();
  useEffect(() => {
    if (!id) return;
    let active = true;
    void init().then(() => load(id)).then(
      book => { if (active) setResult({ id, book }); },
      e => { if (active) setResult({ id, error: String(e) }); },
    );
    return () => { active = false; };
  }, [id, init, load]);
  return result?.id === id ? result : { id };
}
