import { stopFeedback } from "./feedback";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { cn } from "@/lib/utils";
import { useWordbooks } from "@/stores/wordbooks";

export interface SoundToggleProps {
  className?: string;
}

/** 全局声音开关：关掉后所有发音键静默，正在朗读的立刻停下。 */
export function SoundToggle({ className }: SoundToggleProps) {
  const enabled = useWordbooks((s) => s.settings.soundEnabled);
  const setSoundEnabled = useWordbooks((s) => s.setSoundEnabled);

  return (
    <Button
      variant="ghost"
      iconOnly
      className={cn(className)}
      aria-label={enabled ? "关闭声音" : "打开声音"}
      title={enabled ? "关闭声音" : "打开声音"}
      aria-pressed={!enabled}
      onClick={() => {
        if (enabled) {
          stopFeedback();
          window.speechSynthesis?.cancel();
        }
        void setSoundEnabled(!enabled);
      }}
    >
      <Icon name={enabled ? "volume" : "volumeOff"} size={20} />
    </Button>
  );
}
