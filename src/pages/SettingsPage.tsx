import { useState } from "react";
import type { FiwordsData } from "../hooks/useFiwords";
import type { ThemeMode } from "../lib/types";
import type { ThemeOrigin } from "../hooks/useTheme";
import type { Lang } from "../lib/i18n/types";
import { listAlgorithms } from "../lib/srs";
import { exportMemoryFile, importMemoryFile } from "../lib/storage/io";
import { downloadText, pickTextFile } from "../lib/file";
import { lookupProviders } from "../lib/lookup";
import { setLang, t } from "../lib/i18n";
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

  if (!settings) return <div className="page"><div className="empty">{t("common.loading")}</div></div>;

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
    setMsg(t("settings.exportedMemory"));
  };

  const onImportMemory = async () => {
    const picked = await pickTextFile(".json");
    if (!picked) return;
    try {
      const file = JSON.parse(picked.text);
      if (!confirm(t("common.importMemoryConfirm"))) return;
      await doImportMemory(file);
      setMsg(t("settings.importedMemory"));
    } catch (err: any) {
      setMsg(t("settings.importFailed", { msg: err?.message ?? "invalid file" }));
    }
  };

  const onLanguage = (l: Lang) => {
    updateSettings({ language: l });
    setLang(l);
  };

  const algos = listAlgorithms();

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-title">{t("settings.title")}</div>
      </header>

      {msg && <div className="banner">{msg}</div>}

      <section className="card">
        <div className="card-title">{t("settings.plan")}</div>
        <div className="field-row">
          <label>{t("settings.newPerDay")}</label>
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
          <label>{t("settings.reviewCap")}</label>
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
          <span className="muted small">{t("settings.zeroUnlimited")}</span>
        </div>
      </section>

      <section className="card">
        <div className="card-title">{t("settings.theme")}</div>
        <div className="theme-switch">
          <button
            className={"theme-opt" + (theme === "light" ? " active" : "")}
            onClick={(e) => onToggleTheme({ x: e.clientX, y: e.clientY })}
          >
            <IconSun /> {t("nav.light")}
          </button>
          <button
            className={"theme-opt" + (theme === "dark" ? " active" : "")}
            onClick={(e) => onToggleTheme({ x: e.clientX, y: e.clientY })}
          >
            <IconMoon /> {t("nav.dark")}
          </button>
        </div>
        <div className="field-row" style={{ marginTop: 14 }}>
          <label>{t("settings.themeTransition")}</label>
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
        <span className="muted small">{t("settings.themeTransitionDesc")}</span>
      </section>

      <section className="card">
        <div className="card-title">{t("settings.language")}</div>
        <div className="field-row">
          <label>{t("settings.language")}</label>
          <div className="seg">
            <button className={"seg-opt" + (settings.language === "zh" ? " active" : "")} onClick={() => onLanguage("zh")}>中文</button>
            <button className={"seg-opt" + (settings.language === "en" ? " active" : "")} onClick={() => onLanguage("en")}>English</button>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-title">{t("settings.spellTest")}</div>
        <div className="field-row">
          <label>{t("settings.spellTest")}</label>
          <button
            type="button"
            role="switch"
            aria-checked={settings.spellTest}
            className={"switch" + (settings.spellTest ? " on" : "")}
            onClick={() => updateSettings({ spellTest: !settings.spellTest })}
          >
            <span className="knob" />
          </button>
        </div>
        <span className="muted small">{t("settings.spellTestDesc")}</span>
        <div className="field-row" style={{ marginTop: 14 }}>
          <label>{t("settings.spellTolerance")}</label>
          <input
            className="range"
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.spellTolerance}
            disabled={!settings.spellTest}
            onChange={(e) => updateSettings({ spellTolerance: Number(e.target.value) })}
          />
          <span className="muted small">{settings.spellTolerance}%</span>
        </div>
        <span className="muted small">{t("settings.spellToleranceDesc")}</span>
      </section>

      <section className="card">
        <div className="card-title">{t("settings.lookup")}</div>
        <div className="field-row">
          <label>{t("settings.lookupPlatform")}</label>
          <select
            className="select"
            value={settings.lookupProvider}
            onChange={(e) => updateSettings({ lookupProvider: e.target.value })}
          >
            {lookupProviders.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <span className="muted small">{t("settings.lookupDesc")}</span>
      </section>

      <section className="card">
        <div className="card-title">{t("settings.algorithm")}</div>
        {algos.map((a) => (
          <div className="algo-item" key={a.id}>
            <div className="strong">
              {a.name}
              {a.id === settings.algorithmId && <span className="tag tag-accent">{t("settings.defaultTag")}</span>}
            </div>
            <div className="muted small">{a.description}</div>
          </div>
        ))}
        <p className="muted small">{t("settings.algorithmPluggable")}</p>
      </section>

      <section className="card">
        <div className="card-title">{t("settings.account")}</div>
        <p className="muted small">{t("settings.accountDesc")}</p>
        <div className="row gap">
          <button className="btn btn-ghost" onClick={onExportMemory}>
            <IconDownload /> {t("settings.exportMemory")}
          </button>
          <button className="btn btn-ghost" onClick={onImportMemory}>
            <IconUpload /> {t("settings.importMemory")}
          </button>
        </div>
      </section>

      <section className="card about">
        <div className="strong">{t("settings.about", { version: APP_CONFIG.version })}</div>
        <div className="muted small">{t("settings.aboutDesc", { slogan: APP_CONFIG.slogan, desc: APP_CONFIG.description })}</div>
      </section>
    </div>
  );
}
