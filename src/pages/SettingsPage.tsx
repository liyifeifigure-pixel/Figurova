import { useState } from "react";
import { Link } from "react-router-dom";
import type { FiwordsData } from "../hooks/useFiwords";
import type { ThemeMode } from "../lib/types";
import type { ThemeOrigin } from "../hooks/useTheme";
import type { Lang } from "../lib/i18n/types";
import { listAlgorithms } from "../lib/srs";
import { exportMemoryFile, importMemoryFile } from "../lib/storage/io";
import { downloadText, pickTextFile } from "../lib/file";
import { lookupProviders } from "../lib/lookup";
import { listPacks, animatePackChange } from "../lib/theme/packs";
import { setLang, t } from "../lib/i18n";
import { speak } from "../lib/sound_speak";
import { APP_CONFIG } from "../config";
import logo from "../assets/logo.png";
import { IconDownload, IconUpload, IconSun, IconMoon } from "../components/Icons";
import { SyncPanel } from "../components/SyncPanel";
import { GUIDE_MD, GUIDE_FILENAME } from "../lib/guide";

/** 导出软件文档 */
function downloadGuide() {
  downloadText(GUIDE_FILENAME, GUIDE_MD);
}

interface Props {
  data: FiwordsData;
  theme: ThemeMode;
  onToggleTheme: (origin?: ThemeOrigin) => void;
  onShowTutorial?: () => void;
}

export function SettingsPage({ data, theme, onToggleTheme, onShowTutorial }: Props) {
  const { settings, updateSettings, doExportMemory, doImportMemory } = data;
  const [msg, setMsg] = useState<string>("");
  // 试听反馈。注意：所有 Hook 必须在下方 early return 之前调用，否则会触发
  // "Rendered more hooks than during the previous render" 导致白屏。
  const [speakMsg, setSpeakMsg] = useState<string>("");

  if (!settings) return <div className="page"><div className="empty">{t("common.loading")}</div></div>;

  const setNew = (n: number) => {
    const v = Math.max(1, Math.min(100, Math.floor(n || 1)));
    updateSettings({ newPerDay: v });
  };
  const setCap = (n: number) => {
    const v = Math.max(0, Math.min(500, Math.floor(n || 0)));
    updateSettings({ reviewCap: v });
  };
  const setGroupSize = (n: number) => {
    const v = Math.max(1, Math.min(200, Math.floor(n || 1)));
    updateSettings({ challengeGroupSize: v });
  };
  const setNewWordMode = (m: "normal" | "type") => updateSettings({ newWordMode: m });
  const setHotkeys = (s: string) => {
    const v = s.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4);
    updateSettings({ challengeHotkeys: v });
  };
  const setModeToggleKey = (s: string) => updateSettings({ modeToggleHotkey: s.trim().slice(0, 12) });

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
        <div className="card-title">{t("challenge.title")}</div>
        <div className="field-row">
          <label>{t("challenge.groupSize")}</label>
          <div className="stepper">
            <button onClick={() => setGroupSize(settings.challengeGroupSize - 5)}>−</button>
            <input
              type="number"
              value={settings.challengeGroupSize}
              min={1}
              max={200}
              onChange={(e) => setGroupSize(Number(e.target.value))}
            />
            <button onClick={() => setGroupSize(settings.challengeGroupSize + 5)}>+</button>
          </div>
          <span className="muted small">{t("challenge.groupSizeHint")}</span>
        </div>
        <div className="field-row">
          <label>{t("challenge.hotkeys")}</label>
          <input
            className="select"
            style={{ width: 96 }}
            value={settings.challengeHotkeys}
            maxLength={4}
            onChange={(e) => setHotkeys(e.target.value)}
          />
          <span className="muted small">{t("challenge.hotkeysHint")}</span>
        </div>
        <div className="field-row">
          <label>{t("study.mode")}</label>
          <div className="seg">
            <button className={"seg-opt" + (settings.newWordMode === "normal" ? " active" : "")} onClick={() => setNewWordMode("normal")}>{t("study.modeNormal")}</button>
            <button className={"seg-opt" + (settings.newWordMode === "type" ? " active" : "")} onClick={() => setNewWordMode("type")}>{t("study.modeType")}</button>
          </div>
        </div>
        <div className="field-row">
          <label>{t("settings.modeToggleKey")}</label>
          <input
            className="select"
            style={{ width: 96 }}
            value={settings.modeToggleHotkey}
            maxLength={12}
            onChange={(e) => setModeToggleKey(e.target.value)}
          />
          <span className="muted small">{t("settings.modeToggleKeyHint")}</span>
        </div>
      </section>

      <section className="card">
        <div className="card-title">{t("settings.speech")}</div>
        <div className="field-row">
          <label>{t("settings.speechRate")}</label>
          <input
            className="range"
            type="range"
            min={0.5}
            max={2}
            step={0.1}
            value={settings.speechRate}
            onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })}
          />
          <span className="muted small">{settings.speechRate.toFixed(1)}×</span>
        </div>
        <span className="muted small">{t("settings.speechRateHint")}</span>
        <div className="field-row" style={{ marginTop: 14 }}>
          <label>{t("settings.autoSpeak")}</label>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoSpeak}
            className={"switch" + (settings.autoSpeak ? " on" : "")}
            onClick={() => updateSettings({ autoSpeak: !settings.autoSpeak })}
          >
            <span className="knob" />
          </button>
        </div>
        <span className="muted small">{t("settings.autoSpeakDesc")}</span>
        <div className="field-row" style={{ marginTop: 14 }}>
          <label>{t("settings.autoAdvance")}</label>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoAdvance}
            className={"switch" + (settings.autoAdvance ? " on" : "")}
            onClick={() => updateSettings({ autoAdvance: !settings.autoAdvance })}
          >
            <span className="knob" />
          </button>
        </div>
        <span className="muted small">{t("settings.autoAdvanceDesc")}</span>
        <div className="field-row" style={{ marginTop: 14 }}>
          <label>{t("settings.speechTest")}</label>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              setSpeakMsg("…");
              const r = await speak("Hello, this is Figurova.", { rate: settings.speechRate });
              setSpeakMsg(r.ok ? t("settings.speechTestOk") : t("settings.speechTestFail") + `（${r.reason}）`);
            }}
          >
            🔊 {t("settings.speechTestBtn")}
          </button>
          {speakMsg && <span className="muted small">{speakMsg}</span>}
        </div>
      </section>

      <section className="card">
        <div className="card-title">{t("settings.theme")}</div>
        <div className="field-row">
          <label>{t("settings.themePack")}</label>
          <select
            className="select"
            value={settings.themePackId ?? ""}
            onChange={(e) => {
              const id = e.target.value || undefined;
              const rect = (e.target as HTMLSelectElement).getBoundingClientRect();
              const origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
              // 切回默认（无包）时用 settings.theme 作为明暗，而非当前包 mode（theme prop）
              animatePackChange(id, settings.theme, origin, () => {
                updateSettings({ themePackId: id });
              });
            }}
          >
            <option value="">{t("settings.themePackNone")}</option>
            {listPacks().map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <span className="muted small">{t("settings.themePackDesc")}</span>
        {settings.themePackId ? (
          <p className="muted small" style={{ marginTop: 12 }}>{t("settings.themePackActive")}</p>
        ) : (
          <div className="theme-switch" style={{ marginTop: 14 }}>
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
        )}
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

        <div className="field-row" style={{ marginTop: 14 }}>
          <label>{t("settings.splashEnabled")}</label>
          <button
            type="button"
            role="switch"
            aria-checked={settings.splashEnabled}
            className={"switch" + (settings.splashEnabled ? " on" : "")}
            onClick={() => updateSettings({ splashEnabled: !settings.splashEnabled })}
          >
            <span className="knob" />
          </button>
        </div>
        <span className="muted small">{t("settings.splashEnabledDesc")}</span>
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

      <SyncPanel onImported={() => data.refresh()} />

      <section className="card">
        <div className="card-title">帮助</div>
        <div className="row gap">
          <button className="btn btn-ghost" onClick={() => onShowTutorial?.()}>
            {t("settings.viewTutorial")}
          </button>
          <button className="btn btn-ghost" onClick={() => downloadGuide()}>
            {t("settings.exportGuide")}
          </button>
        </div>
      </section>

      <section className="card about">
        <div className="about-avatar">
          <img src={logo} alt="Figuro" />
        </div>
        <div className="strong">{t("settings.about", { version: APP_CONFIG.version })}</div>
        <div className="muted small">{t("settings.aboutDesc", { slogan: APP_CONFIG.slogan, desc: APP_CONFIG.description })}</div>
        <Link to="/privacy" className="muted small" style={{ display: "inline-block", marginTop: 8, color: "var(--accent)" }}>隐私政策</Link>
      </section>
    </div>
  );
}
