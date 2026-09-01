import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Capacitor } from "@capacitor/core";

interface Props {
  onKey?: (key: string) => void;
  onBackspace?: () => void;
  onEnter?: () => void;
  visible?: boolean;
}

export function VirtualKeyboard({ onKey, onBackspace, onEnter, visible = true }: Props) {
  const isAndroid = Capacitor.getPlatform() === "android";
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setSlot(document.getElementById("kb-slot"));
  }, []);

  useEffect(() => {
    if (!slot) return;
    if (visible) slot.classList.add("kb-active");
    else slot.classList.remove("kb-active");
    return () => slot.classList.remove("kb-active");
  }, [visible, slot]);

  const handleKey = useCallback(
    (e: React.PointerEvent, k: string) => { e.preventDefault(); onKey?.(k); },
    [onKey],
  );
  const handleBackspace = useCallback(
    (e: React.PointerEvent) => { e.preventDefault(); onBackspace?.(); },
    [onBackspace],
  );
  const handleEnter = useCallback(
    (e: React.PointerEvent) => { e.preventDefault(); onEnter?.(); },
    [onEnter],
  );

  if (!isAndroid || !slot) return null;

  const row1 = ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"];
  const row2 = ["a", "s", "d", "f", "g", "h", "j", "k", "l"];
  const row3 = ["z", "x", "c", "v", "b", "n", "m"];

  return createPortal(
    <div className={"vk-panel" + (visible ? " vk-show" : "")}>
      <div className="vk-rows">
        <div className="vk-row">
          {row1.map((k) => (
            <button key={k} className="vk-key" onPointerDown={(e) => handleKey(e, k)}>
              {k.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="vk-row">
          <div className="vk-pad" />
          {row2.map((k) => (
            <button key={k} className="vk-key" onPointerDown={(e) => handleKey(e, k)}>
              {k.toUpperCase()}
            </button>
          ))}
          <div className="vk-pad" />
        </div>
        <div className="vk-row">
          <div className="vk-pad-left" />
          {row3.map((k) => (
            <button key={k} className="vk-key" onPointerDown={(e) => handleKey(e, k)}>
              {k.toUpperCase()}
            </button>
          ))}
          <button className="vk-key vk-backspace" onPointerDown={handleBackspace} aria-label="backspace">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
              <line x1="18" y1="9" x2="12" y2="15" />
              <line x1="12" y1="9" x2="18" y2="15" />
            </svg>
          </button>
          <div className="vk-pad-right" />
        </div>
        <div className="vk-row">
          <button className="vk-key vk-enter" onPointerDown={handleEnter} aria-label="enter">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </button>
        </div>
      </div>
    </div>,
    slot,
  );
}
