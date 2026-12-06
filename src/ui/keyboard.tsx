import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const ROWS = [
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
  ["z", "x", "c", "v", "b", "n", "m"],
];

export interface KeyboardProps {
  /** 当前已输入的文本 */
  value: string;
  /** 每次按键后回调完整文本，由调用方决定怎么存 */
  onChange: (next: string) => void;
  /** 不传就不显示提交键 */
  onSubmit?: () => void;
  /** 提交键上的文字，默认「提交」 */
  submitLabel?: string;
  maxLength?: number;
  disabled?: boolean;
  /** 长按删除键清空整个输入，由设置项控制 */
  clearOnLongPress?: boolean;
  className?: string;
}

/**
 * 英文屏幕键盘。只负责出按键和拼文本，不关心输入框长什么样。
 *
 * 用在需要英文输入的地方时，把目标 input 设成 readonly 或 inputMode="none"，
 * 否则系统输入法会和它同时响应。
 */
export function Keyboard({
  value,
  onChange,
  onSubmit,
  submitLabel = "提交",
  maxLength,
  disabled,
  clearOnLongPress = false,
  className,
}: KeyboardProps) {
  const insert = (ch: string) => {
    if (disabled) return;
    if (maxLength !== undefined && value.length >= maxLength) return;
    onChange(value + ch);
  };

  const holdTimer = useRef<number | null>(null);

  const clearHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };

  useEffect(() => clearHold, []);

  const deleteOne = () => {
    if (disabled || !value) return;
    onChange(value.slice(0, -1));
  };

  const handleBackspaceDown = () => {
    deleteOne();
    if (!clearOnLongPress || disabled || !value) return;
    clearHold();
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      onChange("");
    }, 550);
  };

  const keyClass =
    "flex h-10 min-w-0 flex-1 items-center justify-center rounded-[12px] border border-[var(--glass-border)] bg-card text-lead text-foreground transition-[background-color,transform] duration-fast hover:bg-[var(--key-bg-hover)] active:translate-y-px active:bg-[var(--key-bg-active)] disabled:pointer-events-none disabled:opacity-40";
  const fnClass =
    "flex h-10 min-w-0 items-center justify-center rounded-[12px] bg-secondary-container text-[13px] text-muted transition-[background-color,transform] duration-fast hover:bg-[var(--key-bg-hover)] active:translate-y-px active:bg-[var(--key-bg-active)] disabled:pointer-events-none disabled:opacity-40";

  return (
    <div className={cn("flex w-full flex-col gap-[5px]", className)}>
      {ROWS.map((row, i) => (
        <div key={i} className="flex gap-[5px]">
          {i === 1 && <div className="flex-[0.5]" aria-hidden="true" />}

          {i === 2 && (
            <button
              type="button"
              aria-label="连字符"
              disabled={disabled}
              onClick={() => insert("-")}
              className={cn(keyClass, "flex-[1.5]")}
            >
              -
            </button>
          )}

          {row.map((ch) => (
            <button
              key={ch}
              type="button"
              aria-label={`按键 ${ch}`}
              disabled={disabled}
              onClick={() => insert(ch)}
              className={cn(keyClass, "[font-weight:var(--font-weight-latin)]")}
            >
              {ch}
            </button>
          ))}

          {i === 1 && <div className="flex-[0.5]" aria-hidden="true" />}

          {i === 2 && (
            <button
              type="button"
              aria-label="退格"
              disabled={disabled || !value}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                handleBackspaceDown();
              }}
              onPointerUp={clearHold}
              onPointerLeave={clearHold}
              onPointerCancel={clearHold}
              onClick={(e) => {
                // 键盘 Enter/空格触发的 click 没有指针事件，补一次单删
                if (e.detail === 0) deleteOne();
              }}
              onContextMenu={(e) => e.preventDefault()}
              className={cn(
                fnClass,
                "flex-[1.5] text-foreground [touch-action:manipulation]",
              )}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="h-5 w-5"
              >
                <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7 6-7z" />
                <path d="M16 9l-5 6M11 9l5 6" />
              </svg>
            </button>
          )}
        </div>
      ))}

      <div className="flex gap-[5px]">
        <button
          type="button"
          aria-label="撇号"
          disabled={disabled}
          onClick={() => insert("'")}
          className={keyClass}
        >
          '
        </button>
        <button
          type="button"
          aria-label="空格"
          disabled={disabled}
          onClick={() => insert(" ")}
          className={cn(fnClass, "flex-[4]")}
        >
          空格
        </button>
        {onSubmit && (
          <button
            type="button"
            disabled={disabled}
            onClick={onSubmit}
            className="flex h-11 flex-[2] items-center justify-center rounded-[12px] bg-primary text-body text-primary-foreground transition-[background-color,transform] duration-fast hover:bg-primary-hover active:translate-y-px active:bg-primary-hover disabled:pointer-events-none disabled:opacity-40"
          >
            {submitLabel}
          </button>
        )}
      </div>
    </div>
  );
}
