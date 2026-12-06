import { useId, useEffect, useState, type MouseEvent } from "react";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { pageGutter } from "@/app/layout";
import { useWordbooks } from "@/stores/wordbooks";
import { backupFileName, buildBackup, restoreBackup } from "@/lib/storage/backup";
import { pickTextFile, saveTextFile } from "@/lib/fs-io";
import {
  useThemeStore,
  type ThemeMode,
  type ThemePackId,
} from "@/features/theme/store";
import { useThemeReveal } from "@/modules/theme-reveal";
import { ttsHealth, speakWord } from "@/lib/speech";
import { cn } from "@/lib/utils";

/** 答对后停留时长的可调范围与步长（毫秒） */
const AUTO_NEXT_MIN = 100;
const AUTO_NEXT_MAX = 1500;
const AUTO_NEXT_STEP = 20;

const THEMES: { label: string; pack: ThemePackId; mode?: ThemeMode }[] = [
  { label: "浅色", pack: "default", mode: "light" },
  { label: "深色", pack: "default", mode: "dark" },
  { label: "跟随系统", pack: "default", mode: "system" },
  { label: "极光", pack: "aurora" },
  { label: "粉橙", pack: "pink-orange" },
];

/** 字重按 10 为一档连续调；CSS 的合法区间是 1–1000 */
const WEIGHT_STEP = 10;

/** 原生朗读诊断状态 → 人话。取值见 lib/speech.ts 的 ttsHealth */
function ttsLabel(state: string): string {
  if (state === "pending") return "初始化中";
  if (state === "engine") return "系统未安装可用的语音包";
  if (state === "ready-lang") return "缺英语音色，已改用系统默认音色";
  if (state === "ready") return "正常（可点右侧试听）";
  if (state.startsWith("spoke-0")) return "已触发朗读；仍无声请检查媒体音量";
  if (state.startsWith("spoke-")) return `引擎拒绝朗读（返回 ${state.slice(6)}）`;
  return state;
}

function WeightSlider({
  label,
  hint,
  value,
  min,
  max,
  step = WEIGHT_STEP,
  format = String,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  onChange: (weight: number) => void;
}) {
  const id = useId();
  /** 拖动时只改本地值，松手才落库，避免滑一下写几十次 */
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;

  const commit = () => {
    if (draft === null) return;
    const next = draft;
    setDraft(null);
    if (next !== value) onChange(next);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={id} className="text-body text-foreground">
          {label}
        </label>
        <span className="text-caption text-muted">{hint}</span>
      </div>
      <div className="flex min-w-[220px] flex-1 items-center justify-end gap-3">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={shown}
          onChange={(e) => setDraft(Number(e.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
          className="w-full max-w-[280px] cursor-pointer accent-primary"
        />
        <span className="w-16 shrink-0 text-right text-body tabular-nums text-foreground">
          {format(shown)}
        </span>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const storedMs = useWordbooks((s) => s.settings.challengeAutoNextMs);
  const setAutoNextMs = useWordbooks((s) => s.setChallengeAutoNextMs);
  const latinWeight = useWordbooks((s) => s.settings.fontWeightLatin);
  const cjkWeight = useWordbooks((s) => s.settings.fontWeightCjk);
  const setLatinWeight = useWordbooks((s) => s.setFontWeightLatin);
  const setCjkWeight = useWordbooks((s) => s.setFontWeightCjk);
  const speechVolume = useWordbooks((s) => s.settings.speechVolume);
  const speechRate = useWordbooks((s) => s.settings.speechRate);
  const setSpeechVolume = useWordbooks((s) => s.setSpeechVolume);
  const setSpeechRate = useWordbooks((s) => s.setSpeechRate);
  const clearOnLongPress = useWordbooks((s) => s.settings.clearOnLongPress);
  const setClearOnLongPress = useWordbooks((s) => s.setClearOnLongPress);

  const pack = useThemeStore((s) => s.pack);
  const mode = useThemeStore((s) => s.mode);
  const setPack = useThemeStore((s) => s.setPack);
  const setMode = useThemeStore((s) => s.setMode);
  const themeReveal = useThemeReveal();

  /** 安卓端显示原生语音引擎状态（桌面走系统 Web Speech，不需要） */
  const isAndroid = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
  const [ttsState, setTtsState] = useState<ReturnType<typeof ttsHealth> | null>(
    isAndroid ? ttsHealth() : null,
  );
  useEffect(() => {
    if (!isAndroid) return;
    const id = window.setInterval(() => setTtsState(ttsHealth()), 1200);
    return () => window.clearInterval(id);
  }, [isAndroid]);

  /** 拖动过程中只改本地值，松手才落库，避免滑一下写几十次 */
  const [draft, setDraft] = useState<number | null>(null);
  const ms = draft ?? storedMs;

  /** 备份进行中：按钮置灰，避免连点 */
  const [backupBusy, setBackupBusy] = useState<null | "export" | "import">(null);
  /** 一次性结果反馈，两秒后自动消失 */
  const [backupNote, setBackupNote] = useState<string | null>(null);

  const flash = (text: string) => {
    setBackupNote(text);
    window.setTimeout(() => setBackupNote(null), 2000);
  };

  const exportBackup = async () => {
    setBackupBusy("export");
    try {
      const file = await buildBackup();
      const saved = await saveTextFile(backupFileName(), JSON.stringify(file));
      if (saved) flash("已导出");
    } catch (err) {
      flash(err instanceof Error ? err.message : "导出失败");
    } finally {
      setBackupBusy(null);
    }
  };

  const importBackup = async () => {
    if (!window.confirm("导入会覆盖当前全部词库、学习进度和打卡记录，确定继续？")) return;
    setBackupBusy("import");
    try {
      const text = await pickTextFile();
      if (text === null) return;
      await restoreBackup(text);
      // 整库换了，直接重启前端，别让内存里的旧状态盖回去
      window.location.reload();
    } catch (err) {
      flash(err instanceof Error ? err.message : "导入失败");
    } finally {
      setBackupBusy(null);
    }
  };

  const commit = () => {
    if (draft === null) return;
    const next = draft;
    setDraft(null);
    if (next !== storedMs) void setAutoNextMs(next);
  };

  const chooseTheme = (e: MouseEvent<HTMLButtonElement>, t: (typeof THEMES)[number]) => {
    // 从按钮位置圆形扩散：新主题「长」出来盖住旧主题
    themeReveal.revealFromEvent(e, () => {
      setPack(t.pack);
      if (t.mode) setMode(t.mode);
    });
  };

  return (
    <div className={cn("mx-auto flex w-full max-w-content flex-col gap-6", pageGutter)}>
      <Card density="compact" className="flex-row flex-wrap items-center justify-between gap-3">
        <span className="text-body font-semibold text-foreground">主题</span>
        <div className="flex flex-wrap items-center gap-1">
          {THEMES.map((t) => {
            const active =
              t.pack === "default" ? pack === "default" && mode === t.mode : pack === t.pack;
            return (
              <Button
                key={`${t.pack}-${t.mode ?? ""}`}
                size="sm"
                variant={active ? "solid" : "ghost"}
                onClick={(e) => chooseTheme(e, t)}
              >
                {t.label}
              </Button>
            );
          })}
        </div>
      </Card>

      <Card density="compact" className="flex flex-col gap-4">
        <WeightSlider
          label="英文粗细"
          hint="单词卡的英文词形、英文选项"
          value={latinWeight}
          min={600}
          max={1000}
          onChange={(v) => void setLatinWeight(v)}
        />
        <WeightSlider
          label="中文粗细"
          hint="单词卡释义、选项释义"
          value={cjkWeight}
          min={400}
          max={800}
          onChange={(v) => void setCjkWeight(v)}
        />
      </Card>

      <Card density="compact" className="flex flex-col gap-4">
        <WeightSlider
          label="读音音量"
          hint="单词发音、自动朗读"
          value={speechVolume}
          min={0}
          max={1}
          step={0.05}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => void setSpeechVolume(v)}
        />
        <WeightSlider
          label="读音速度"
          hint="0.7 是标准语速，越小越慢"
          value={speechRate}
          min={0.5}
          max={1.5}
          step={0.05}
          format={(v) => (Math.abs(v - 0.7) < 1e-9 ? "标准" : `${v.toFixed(2)} 倍`)}
          onChange={(v) => void setSpeechRate(v)}
        />
        {ttsState ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-caption text-muted">安卓语音引擎：{ttsLabel(ttsState)}</span>
            <Button size="sm" variant="ghost" onClick={() => speakWord("apple")}>
              试听
            </Button>
          </div>
        ) : null}
      </Card>

      <Card density="compact" className="flex-row flex-wrap items-center justify-between gap-3">
        <label htmlFor="auto-next-ms" className="text-body font-semibold text-foreground">
          答对后停留
        </label>
        <div className="flex min-w-[220px] flex-1 items-center justify-end gap-3">
          <input
            id="auto-next-ms"
            type="range"
            min={AUTO_NEXT_MIN}
            max={AUTO_NEXT_MAX}
            step={AUTO_NEXT_STEP}
            value={ms}
            onChange={(e) => setDraft(Number(e.target.value))}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
            className="w-full max-w-[280px] cursor-pointer accent-primary"
          />
          <span className="w-16 shrink-0 text-right text-body tabular-nums text-foreground">
            {(ms / 1000).toFixed(2)} 秒
          </span>
        </div>
      </Card>

      <Card density="compact" className="flex-row flex-wrap items-center justify-between gap-3">
        <span className="text-body font-semibold text-foreground">长按删除键清空</span>
        <Button
          size="sm"
          variant={clearOnLongPress ? "solid" : "ghost"}
          aria-pressed={clearOnLongPress}
          onClick={() => void setClearOnLongPress(!clearOnLongPress)}
        >
          {clearOnLongPress ? "开" : "关"}
        </Button>
      </Card>

      <Card density="compact" className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-body font-semibold text-foreground">数据备份</span>
          {backupNote ? <span className="text-caption text-muted">{backupNote}</span> : null}
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={backupBusy !== null}
            onClick={() => void exportBackup()}
          >
            {backupBusy === "export" ? "导出中…" : "导出"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={backupBusy !== null}
            onClick={() => void importBackup()}
          >
            {backupBusy === "import" ? "导入中…" : "导入"}
          </Button>
        </div>
      </Card>

      {/* 版本标识：内测包靠它区分，安装时也便于核对 */}
      <p className="pb-2 text-center text-caption text-muted">
        Figurova v{__APP_VERSION__} · 构建 {__BUILD_STAMP__}
      </p>
    </div>
  );
}
