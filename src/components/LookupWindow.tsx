import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import type { FiwordsData } from "../hooks/useFiwords";
import { getLookupState, subscribeLookup, closeLookup } from "../lib/lookup/store";
import { getLookupProvider, LookupResult } from "../lib/lookup";
import { IconClose, IconSearch } from "./Icons";
import { t } from "../lib/i18n";

interface Props {
  data: FiwordsData;
}

export function LookupWindow({ data }: Props) {
  const [open, setOpen] = useState(getLookupState().open);
  const [word, setWord] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const winRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);

  const onHeadDown = (e: MouseEvent) => {
    const el = winRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    const move = (ev: globalThis.MouseEvent) => {
      if (!dragRef.current) return;
      setPos({
        x: Math.max(0, ev.clientX - dragRef.current.dx),
        y: Math.max(0, ev.clientY - dragRef.current.dy),
      });
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  useEffect(() => {
    return subscribeLookup(() => {
      const s = getLookupState();
      setOpen(s.open);
      if (s.open) {
        setWord(s.initialWord);
        setResult(null);
        setError(null);
        setPos(null);
      }
    });
  }, []);

  const search = async () => {
    const w = word.trim();
    if (!w) return;
    const provider = getLookupProvider(data.settings?.lookupProvider ?? "cn");
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const r = await provider.lookup(w);
      if (!r.meanings.length) {
        setError(t("lookup.notFound", { word: w }));
      } else {
        setResult(r);
      }
    } catch {
      setError(t("lookup.networkError"));
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="lookup-overlay" onClick={closeLookup}>
      <div
        className="lookup-window"
        ref={winRef}
        style={pos ? { position: "fixed", left: pos.x, top: pos.y, transform: "none", margin: 0 } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lookup-head" onMouseDown={onHeadDown} style={{ cursor: "move" }}>
          <div className="lookup-title">{t("lookup.title")}</div>
          <button className="icon-btn" onClick={closeLookup} title={t("lookup.close")}>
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
          <button className="btn btn-primary" onClick={search} disabled={loading || !word.trim()}>
            <IconSearch /> {loading ? t("lookup.searching") : t("nav.lookup")}
          </button>
        </div>

        {error && <div className="banner" style={{ marginTop: 12 }}>{error}</div>}

        {result && (
          <div className="lookup-result">
            <div className="lookup-word">
              <span className="lookup-word-text">{result.word}</span>
              {result.phonetic && <span className="lookup-phon">/{result.phonetic}/</span>}
            </div>
            <ol className="lookup-meanings">
              {result.meanings.slice(0, 12).map((m, i) => (
                <li key={i} className="lookup-meaning">
                  {m.partOfSpeech && <span className="lookup-pos">{m.partOfSpeech}</span>}
                  <span>{m.definition}</span>
                  {m.example && <div className="lookup-example">“{m.example}”</div>}
                </li>
              ))}
            </ol>
            <div className="muted small lookup-source">{t("lookup.source", { name: result.source })}</div>
          </div>
        )}
      </div>
    </div>
  );
}
