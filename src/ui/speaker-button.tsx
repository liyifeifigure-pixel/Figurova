import { cn } from "@/lib/utils";
import { speakWord } from "@/lib/speech";
import { useWordbooks } from "@/stores/wordbooks";

/** 圆形发音键。单词卡和英文选项共用同一个。 */
export function SpeakerButton({ word, className }: { word: string; className?: string }) {
  const soundEnabled = useWordbooks((s) => s.settings.soundEnabled);

  return (
    <button
      type="button"
      onClick={() => {
        if (soundEnabled) speakWord(word);
      }}
      title="朗读"
      aria-label={`朗读 ${word}`}
      className={cn(
        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-outline transition-colors duration-fast hover:bg-interactive-hover active:bg-interactive-press",
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-[15px] w-[15px]"
      >
        <path d="M11 5 6 9H3v6h3l5 4z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
        <path d="M18.5 5.5a9 9 0 0 1 0 13" />
      </svg>
    </button>
  );
}