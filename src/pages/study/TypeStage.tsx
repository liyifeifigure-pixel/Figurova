import { useEffect, useState } from "react";
import { PageTemplate } from "@/app/PageTemplate";
import { sectionGap } from "@/app/layout";
import { Button } from "@/ui/button";
import { Keyboard } from "@/ui/keyboard";
import { TypeDrill, type TypeDrillMode } from "@/ui/type-drill";
import { WordCard } from "@/ui/word-card";
import { cn } from "@/lib/utils";
import { useWordbooks } from "@/stores/wordbooks";
import type { QueueItem } from "@/stores/study";

/**
 * 新词第二步：打字循环练拼写。
 *
 * 卡片是中英版，词形槽位换成打字组件 —— 中文释义还在，边看边敲。
 * 普通版压暗显示目标词，默写版只显示自己敲的字；这是本页的局部开关，
 * 不落库，换词或重进都回到普通版。「下一个」随时可点，不限遍数。
 */
export function TypeStage({
  items,
  initialIndex = 0,
  onCursor,
  onDone,
  onTest,
}: {
  items: QueueItem[];
  /** 断点续做时停在第几个词 */
  initialIndex?: number;
  /** 当前词一变就上报词形，外层据此落快照 */
  onCursor?: (key: string) => void;
  /** 整批练完进测试 */
  onDone: () => void;
  /** 测试失败回退到这个词重练时，由用户点「测试」再回去拼 */
  onTest?: () => void;
}) {
  const clearOnLongPress = useWordbooks((s) => s.settings.clearOnLongPress);

  const [index, setIndex] = useState(initialIndex);
  const [typed, setTyped] = useState("");
  const [mode, setMode] = useState<TypeDrillMode>("normal");

  const item = items[index];

  useEffect(() => {
    onCursor?.(items[index]?.key ?? "");
  }, [items, index, onCursor]);

  const switchMode = (m: TypeDrillMode) => {
    setMode(m);
    setTyped("");
  };

  const next = () => {
    if (index + 1 >= items.length) {
      onDone();
      return;
    }
    setTyped("");
    setIndex(index + 1);
  };

  // 回车等价于点键盘上的「下一个 / 测试」（回退重练时是「测试」）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.repeat)
        return;
      e.preventDefault();
      if (onTest) {
        onTest();
        return;
      }
      if (index + 1 >= items.length) {
        onDone();
        return;
      }
      setTyped("");
      setIndex(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, items.length, onDone, onTest]);

  if (!item) return null;

  const word = item.entry.word;

  return (
    <PageTemplate
      options={[]}
      card={
        <WordCard
          variant="both"
          word={word}
          phonetic={item.entry.phonetic}
          meaning={item.entry.meaning}
          wordSlot={
            <TypeDrill
              word={word}
              typed={typed}
              onTypedChange={setTyped}
              mode={mode}
              fontSize={26}
            />
          }
        />
      }
      footer={
        <div className={cn("flex flex-col", sectionGap)}>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant={mode === "normal" ? "solid" : "outline"}
              onClick={() => switchMode("normal")}
            >
              普通版
            </Button>
            <Button
              size="sm"
              variant={mode === "dictation" ? "solid" : "outline"}
              onClick={() => switchMode("dictation")}
            >
              默写版
            </Button>
          </div>
          <Keyboard
            value={typed}
            onChange={setTyped}
            maxLength={word.length}
            clearOnLongPress={clearOnLongPress}
            onSubmit={onTest ?? next}
            submitLabel={onTest ? "测试" : "下一个"}
          />
        </div>
      }
    />
  );
}
