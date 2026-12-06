import { useCallback, useEffect, useState } from "react";
import { PageTemplate } from "@/app/PageTemplate";
import { sectionGap } from "@/app/layout";
import { Keyboard } from "@/ui/keyboard";
import { SpellBox } from "@/ui/spell-box";
import { WordCard } from "@/ui/word-card";
import { wordKey } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useWordbooks } from "@/stores/wordbooks";
import type { QueueItem } from "@/stores/study";

const CORRECT_MS = 520;
const WRONG_MS = 420;

/**
 * 到期复习：只考拼写，不再点四档自评。
 *
 * 拼对按「通过」记一次，拼错按「忘记」记一次，都自动进下一个；
 * 记忆曲线的档位仍由 scheduler 按这个结果推进。
 */
export function ReviewStage({
  items,
  initialIndex = 0,
  onCursor,
  onResult,
  onDone,
}: {
  items: QueueItem[];
  /** 断点续做时停在第几个词 */
  initialIndex?: number;
  /** 当前词一变就上报词形，外层据此落快照 */
  onCursor?: (key: string) => void;
  onResult: (item: QueueItem, passed: boolean) => void;
  onDone: () => void;
}) {
  const clearOnLongPress = useWordbooks((s) => s.settings.clearOnLongPress);

  const [index, setIndex] = useState(initialIndex);
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<"input" | "correct" | "wrong">("input");
  const [shake, setShake] = useState(false);

  const item = items[index];

  useEffect(() => {
    onCursor?.(items[index]?.key ?? "");
  }, [items, index, onCursor]);

  const advance = useCallback(() => {
    if (index + 1 >= items.length) {
      onDone();
      return;
    }
    setTyped("");
    setStatus("input");
    setShake(false);
    setIndex(index + 1);
  }, [index, items.length, onDone]);

  const submit = useCallback(() => {
    if (!item || status !== "input") return;

    if (wordKey(typed) === item.key) {
      setStatus("correct");
      onResult(item, true);
      window.setTimeout(advance, CORRECT_MS);
      return;
    }

    setStatus("wrong");
    setShake(true);
    onResult(item, false);
    window.setTimeout(() => {
      setShake(false);
      advance();
    }, WRONG_MS);
  }, [item, status, typed, onResult, advance]);

  // 物理键盘与屏幕键盘共用同一份输入；判定后就不再收字
  useEffect(() => {
    const max = item ? item.entry.word.length + 4 : 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || status !== "input") return;

      if (e.key === "Backspace") {
        e.preventDefault();
        setTyped((t) => t.slice(0, -1));
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
        return;
      }
      if (e.key.length !== 1) return;
      e.preventDefault();
      setTyped((t) => (t.length >= max ? t : t + e.key));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, status, submit]);

  if (!item) return null;

  const word = item.entry.word;

  return (
    <PageTemplate
      options={[]}
      card={
        <WordCard
          variant="both"
          word={word}
          meaning={item.entry.meaning}
          hidePhonetic
          wordSlot={
            <SpellBox
              value={typed}
              tone={status === "correct" ? "correct" : status === "wrong" ? "wrong" : "idle"}
              shake={shake}
            />
          }
        />
      }
      footer={
        <div className={cn("flex flex-col", sectionGap)}>
          <Keyboard
            value={typed}
            onChange={setTyped}
            onSubmit={submit}
            maxLength={word.length + 4}
            disabled={status !== "input"}
            clearOnLongPress={clearOnLongPress}
          />
        </div>
      }
    />
  );
}
