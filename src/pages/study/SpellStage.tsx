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

const SHAKE_MS = 420;

/**
 * 新词第三步：拼写测试。
 *
 * 卡片只留中文释义和发音键（音标等于给答案，不显示），词形槽位换成输入框。
 * 拼对算过；拼错抖一下、清空输入，这个词由外层排回打字循环，用户练完自己再点测试。
 */
export function SpellStage({
  items,
  initialIndex = 0,
  onCursor,
  onPass,
  onFail,
  onDone,
}: {
  items: QueueItem[];
  /** 断点续做时停在第几个词 */
  initialIndex?: number;
  /** 当前词一变就上报词形，外层据此落快照 */
  onCursor?: (key: string) => void;
  onPass: (item: QueueItem) => void;
  onFail: (item: QueueItem) => void;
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

  const submit = useCallback(() => {
    if (!item || status !== "input") return;

    if (wordKey(typed) === item.key) {
      setStatus("correct");
      onPass(item);
      return;
    }

    setStatus("wrong");
    setShake(true);
    window.setTimeout(() => {
      setShake(false);
      // 测试失败：交给外层回退到这个词的打字循环
      onFail(item);
    }, SHAKE_MS);
  }, [item, status, typed, onPass, onFail]);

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

  // 拼对后自动进下一个，留一点时间看正确状态
  useEffect(() => {
    if (status !== "correct") return;
    const tm = window.setTimeout(() => {
      if (index + 1 >= items.length) {
        onDone();
        return;
      }
      setTyped("");
      setStatus("input");
      setIndex(index + 1);
    }, 520);
    return () => window.clearTimeout(tm);
  }, [status, index, items.length, onDone]);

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
