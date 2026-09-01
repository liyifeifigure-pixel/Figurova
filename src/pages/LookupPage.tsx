import { useEffect, useMemo, useState } from "react";
import type { FiwordsData } from "../hooks/useFiwords";
import { getLookupProvider, LookupResult } from "../lib/lookup";
import { IconClose, IconSearch } from "../components/Icons";
import { Phonetic } from "../components/Phonetic";
import { Math } from "../components/Math";
import { RichText } from "../components/RichText";
import { t } from "../lib/i18n";

interface Props {
  data: FiwordsData;
}

// 独立查词窗口（Electron BrowserWindow，无框）内的页面。
// 标题栏通过 CSS -webkit-app-region 实现拖拽；关闭按钮经 preload 通知主进程关窗。
export function LookupPage({ data }: Props) {
  const [word, setWord] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = async (w?: string) => {
    const term = (w ?? word).trim();
    if (!term) return;
    const provider = getLookupProvider(data.settings?.lookupProvider ?? "cn");
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const r = await provider.lookup(term);
      if (!r.meanings.length) {
        setError(t("lookup.notFound", { word: term }));
      } else {
        setResult(r);
      }
    } catch {
      setError(t("lookup.networkError"));
    } finally {
      setLoading(false);
    }
  };

  // 页面就绪：通知主进程，并注册初始词回调
  useEffect(() => {
    const api = window.fiwords;
    if (!api) return;
    api.notifyReady();
    const off = api.onLookupInit((w) => {
      setWord(w);
      if (w) search(w);
    });
    return off;
    // 仅在挂载时注册一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 设置（含主题背景）加载完成后，通知主进程显示窗口，避免先白底再闪出主题色
  useEffect(() => {
    if (!data.loading) {
      window.fiwords?.showSelf?.();
    }
  }, [data.loading]);

  const close = () => window.fiwords?.closeSelf();

  // 在线结果的美式音标来自词典 API；英式音标若有本地词库匹配则取内置数据。
  const localEntry = useMemo(() => {
    if (!result) return null;
    const w = result.word.toLowerCase();
    for (const wb of data.wordbooks) {
      const e = wb.entries.find((x) => x.word.toLowerCase() === w);
      if (e) return e;
    }
    return null;
  }, [result, data.wordbooks]);

  return (
    <div className="lookup-page">
      <div className="lookup-head" style={{ WebkitAppRegion: "drag" } as React.CSSProperties}>
        <div className="lookup-title">{t("lookup.title")}</div>
        <button
          className="icon-btn"
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
          onClick={close}
          title={t("lookup.close")}
        >
          <IconClose />
        </button>
      </div>
      <div className="lookup-search">
        <input
          className="spell-input"
          autoFocus
          value={word}
          placeholder={t("lookup.inputPlaceholder")}
          onChange={(e) => setWord(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") search();
          }}
        />
        <button className="btn btn-primary" onClick={() => search()} disabled={loading || !word.trim()}>
          <IconSearch /> {loading ? t("lookup.searching") : t("nav.lookup")}
        </button>
      </div>

      {error && <div className="banner" style={{ marginTop: 12 }}>{error}</div>}

      {result && (
        <div className="lookup-result">
          <div className="lookup-word">
            <span className="lookup-word-text">{result.word}</span>
            <Phonetic us={result.phonetic ? `/${result.phonetic}/` : undefined} uk={localEntry?.phoneticUk} />
          </div>
          {localEntry?.formula && (
            <div className="lookup-formula">
              <Math tex={localEntry.formula} block />
            </div>
          )}
          <ol className="lookup-meanings">
            {result.meanings.slice(0, 12).map((m, i) => (
              <li key={i} className="lookup-meaning">
                {m.partOfSpeech && <span className="lookup-pos">{m.partOfSpeech}</span>}
                <RichText text={m.definition} />
                {m.example && <div className="lookup-example">“{m.example}”</div>}
              </li>
            ))}
          </ol>
          <div className="muted small lookup-source">{t("lookup.source", { name: result.source })}</div>
        </div>
      )}
    </div>
  );
}
