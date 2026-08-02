import { useState } from "react";
import type { FiwordsData } from "../hooks/useFiwords";
import type { ThemeMode } from "../lib/types";
import type { ThemeOrigin } from "../hooks/useTheme";
import { listAlgorithms } from "../lib/srs";
import { exportMemoryFile, importMemoryFile } from "../lib/storage/io";
import { downloadText, pickTextFile } from "../lib/file";
import { APP_CONFIG } from "../config";
import { IconDownload, IconUpload, IconSun, IconMoon } from "../components/Icons";

interface Props {
  data: FiwordsData;
  theme: ThemeMode;
  onToggleTheme: (origin?: ThemeOrigin) => void;
}

export function SettingsPage({ data, theme, onToggleTheme }: Props) {
  const { settings, updateSettings, doExportMemory, doImportMemory } = data;
  const [msg, setMsg] = useState<string>("");

  if (!settings) return <div className="page"><div className="empty">加载中…</div></div>;

  const setNew = (n: number) => {
    const v = Math.max(1, Math.min(100, Math.floor(n || 1)));
    updateSettings({ newPerDay: v });
  };
  const setCap = (n: number) => {
    const v = Math.max(0, Math.min(500, Math.floor(n || 0)));
    updateSettings({ reviewCap: v });
  };

  const onExportMemory = async () => {
    const file = await doExportMemory();
    downloadText(`fiwords-account-${file.exportedAt.slice(0, 10)}.json`, JSON.stringify(file, null, 2));
    setMsg("已导出记忆文件（账号）。可把它当作备份或在其他设备导入。");
  };

  const onImportMemory = async () => {
    const picked = await pickTextFile(".json");
    if (!picked) return;
    try {
      const file = JSON.parse(picked.text);
      if (!confirm("导入记忆文件将覆盖当前设置、进度与打卡（即切换账号）。确定继续？")) return;
      await doImportMemory(file);
      setMsg("已导入记忆文件，账号已切换。");
    } catch (err: any) {
      setMsg("导入失败：" + (err?.message ?? "文件无效"));
    }
  };

  const algos = listAlgorithms();

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-title">设置</div>
      </header>

      {msg && <div className="banner">{msg}</div>}

      <section className="card">
        <div className="card-title">学习计划</div>
        <div className="field-row">
          <label>每天新词</label>
          <div className="stepper">
            <button onClick={() => setNew(settings.newPerDay - 1)}>−</button>
            <input
              type="number"
              value={settings.newPerDay}
              min={1}
              max={100}
              onChange={(e) => setNew(Number(e.target.value))}
            />
            <button onClick={() => setNew(settings.newPerDay + 1)}>+</button>
          </div>
        </div>
        <div className="field-row">
          <label>每天复习上限</label>
          <div className="stepper">
            <button onClick={() => setCap(settings.reviewCap - 5)}>−</button>
            <input
              type="number"
              value={settings.reviewCap}
              min={0}
              max={500}
              onChange={(e) => setCap(Number(e.target.value))}
            />
            <button onClick={() => setCap(settings.reviewCap + 5)}>+</button>
          </div>
          <span className="muted small">0 = 不限</span>
        </div>
      </section>

      <section className="card">
        <div className="card-title">主题</div>
        <div className="theme-switch">
          <button
            className={"theme-opt" + (theme === "light" ? " active" : "")}
            onClick={(e) => onToggleTheme({ x: e.clientX, y: e.clientY })}
          >
            <IconSun /> 白
          </button>
          <button
            className={"theme-opt" + (theme === "dark" ? " active" : "")}
            onClick={(e) => onToggleTheme({ x: e.clientX, y: e.clientY })}
          >
            <IconMoon /> 黑
          </button>
        </div>
        <div className="field-row" style={{ marginTop: 14 }}>
          <label>主题切换动画</label>
          <button
            type="button"
            role="switch"
            aria-checked={settings.themeTransition}
            className={"switch" + (settings.themeTransition ? " on" : "")}
            onClick={() => updateSettings({ themeTransition: !settings.themeTransition })}
          >
            <span className="knob" />
          </button>
        </div>
        <span className="muted small">
          切换黑白主题时，以点击处为圆心做圆形扩散过渡（约 0.5s）。默认开启。
        </span>
      </section>

      <section className="card">
        <div className="card-title">记忆算法</div>
        {algos.map((a) => (
          <div className="algo-item" key={a.id}>
            <div className="strong">
              {a.name}
              {a.id === settings.algorithmId && <span className="tag tag-accent">默认</span>}
            </div>
            <div className="muted small">{a.description}</div>
          </div>
        ))}
        <p className="muted small">算法可插拔：按 API 文档实现 SrsAlgorithm 并注册，即可自定义记忆模式。</p>
      </section>

      <section className="card">
        <div className="card-title">账号 / 数据</div>
        <p className="muted small">
          记忆文件包含设置、全部学习进度与打卡记录，可当作账号在其它设备恢复。
        </p>
        <div className="row gap">
          <button className="btn btn-ghost" onClick={onExportMemory}>
            <IconDownload /> 导出记忆文件
          </button>
          <button className="btn btn-ghost" onClick={onImportMemory}>
            <IconUpload /> 导入记忆文件
          </button>
        </div>
      </section>

      <section className="card about">
        <div className="strong">{APP_CONFIG.name} · v{APP_CONFIG.version}</div>
        <div className="muted small">{APP_CONFIG.slogan} — {APP_CONFIG.description}</div>
      </section>
    </div>
  );
}
