import { useCallback, useEffect, useState } from "react";
import { t } from "../lib/i18n";
import { buildSyncPayload, applySyncPayload, type SyncPayload, type SyncStats } from "../lib/sync";

const HOST_KEY = "fiwords.syncHost";

function isDesktop(): boolean {
  return typeof window !== "undefined" && !!(window as any).fiwords?.startSyncServer;
}

function loadHost(): string {
  try { return localStorage.getItem(HOST_KEY) || ""; } catch { return ""; }
}
function saveHost(host: string) {
  try { localStorage.setItem(HOST_KEY, host); } catch { /* ignore */ }
}
function clearHost() {
  try { localStorage.removeItem(HOST_KEY); } catch { /* ignore */ }
}

type Status = "idle" | "serving" | "connecting" | "done" | "error";

interface Props {
  onImported: () => void;
}

export function SyncPanel({ onImported }: Props) {
  const [status, setStatus] = useState<Status>("idle");
  const [url, setUrl] = useState("");
  const [host, setHost] = useState(loadHost());
  const [errMsg, setErrMsg] = useState("");
  const [stats, setStats] = useState<SyncStats | null>(null);
  const desktop = isDesktop();

  // ── 桌面端：启动同步服务器 ──
  const startServer = useCallback(async () => {
    setStatus("serving");
    setErrMsg("");
    try {
      const payload = await buildSyncPayload();
      const r = await (window as any).fiwords.startSyncServer(payload);
      if (r && r.url) setUrl(r.url);
      else { setErrMsg("启动失败"); setStatus("error"); }
    } catch (e: any) {
      setErrMsg(e?.message || "启动失败");
      setStatus("error");
    }
  }, []);

  const stopServer = useCallback(() => {
    (window as any).fiwords?.stopSyncServer();
    setUrl("");
    setStatus("idle");
  }, []);

  // ── 手机端：连接桌面并拉取 ──
  const connectServer = useCallback(async () => {
    const h = host.trim();
    if (!h) return;
    setStatus("connecting");
    setErrMsg("");
    const base = h.includes("://") ? h : `http://${h}:8765`;
    try {
      const res = await fetch(`${base}/sync`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as SyncPayload;
      const s = await applySyncPayload(payload);
      saveHost(h);
      setStats(s);
      setStatus("done");
      onImported();
    } catch (e: any) {
      setErrMsg(e?.message || "连接失败");
      setStatus("error");
    }
  }, [host, onImported]);

  // 组件卸载时若仍在服务，停止（桌面端）
  useEffect(() => {
    return () => {
      if (desktop) (window as any).fiwords?.stopSyncServer();
    };
  }, [desktop]);

  return (
    <section className="card">
      <div className="card-title">{t("sync.title")}</div>

      {desktop ? (
        <>
          <p className="muted small">{t("sync.desktopHint")}</p>
          {status === "serving" && url ? (
            <div>
              <div className="sync-url">{url}</div>
              <div className="sync-status">
                <span className="dot" />{t("sync.waiting")}
              </div>
              <button className="btn" onClick={stopServer}>{t("sync.stop")}</button>
            </div>
          ) : (
            <button className="btn btn-primary btn-block" onClick={startServer}>
              {t("sync.start")}
            </button>
          )}
        </>
      ) : (
        <>
          <p className="muted small">{t("sync.mobileHint")}</p>
          <div className="field-row sync-row">
            <input
              className="select"
              style={{ flex: 1, minWidth: 0 }}
              inputMode="decimal"
              placeholder="192.168.x.x"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              disabled={status === "connecting"}
            />
            <button
              className="btn btn-primary"
              onClick={connectServer}
              disabled={status === "connecting" || !host.trim()}
            >
              {status === "connecting" ? "…" : t("sync.connect")}
            </button>
          </div>
          {host && (
            <button className="link small" onClick={() => { clearHost(); setHost(""); }}>
              {t("sync.forget")}
            </button>
          )}
        </>
      )}

      {status === "done" && stats && (
        <div className="banner banner-ok">
          {t("sync.done")} · {t("sync.wordsCount", { n: stats.words, w: stats.wordbooks })}
        </div>
      )}
      {errMsg && <div className="banner banner-err">{errMsg}</div>}
    </section>
  );
}
