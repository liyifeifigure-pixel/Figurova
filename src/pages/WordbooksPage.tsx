import { useState } from "react";
import type { FiwordsData } from "../hooks/useFiwords";
import { serializeWordbook } from "../lib/storage/io";
import { downloadText, pickTextFile } from "../lib/file";
import { IconCheck, IconUpload, IconDownload, IconTrash } from "../components/Icons";
import { t } from "../lib/i18n";

interface Props {
  data: FiwordsData;
}

function detectFormat(name: string): "json" | "csv" | "tsv" | "txt" {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "csv") return "csv";
  if (ext === "tsv") return "tsv";
  if (ext === "txt") return "txt";
  return "json";
}

export function WordbooksPage({ data }: Props) {
  const { wordbooks, activeWordbooks, selectWordbook, toggleStudyWordbook, setCurrentStudyWordbook, addWordbook, removeWordbook } = data;
  const [msg, setMsg] = useState<string>("");

  const inStudy = (id: string) => activeWordbooks?.some((w) => w.id === id);

  const onImport = async () => {
    setMsg("");
    const picked = await pickTextFile();
    if (!picked) return;
    try {
      const fmt = detectFormat(picked.name);
      const wb = await addWordbook(picked.text, fmt);
      setMsg(t("wordbooks.imported", { name: wb.name, n: wb.entries.length }));
    } catch (err: any) {
      setMsg(t("wordbooks.importFailed", { msg: err?.message ?? t("wordbooks.importFailed", { msg: "" }) }));
    }
  };

  const onExport = (id: string) => {
    const wb = wordbooks.find((w) => w.id === id);
    if (!wb) return;
    downloadText(`${wb.id}.json`, serializeWordbook(wb), "application/json");
  };

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-title">{t("wordbooks.title")}</div>
        <button className="btn btn-primary" onClick={onImport}>
          <IconUpload /> {t("wordbooks.importBook")}
        </button>
      </header>

      {msg && <div className="banner">{msg}</div>}

      <div className="card">
        <div className="card-title">{t("wordbooks.myBooks", { n: wordbooks.length })}</div>
        <div className="wb-list">
          {wordbooks.map((wb) => {
            const studying = inStudy(wb.id);
            return (
              <div className={"wb-item" + (studying ? " active" : "")} key={wb.id}>
                <button className="wb-main" onClick={async () => {
                  const nextStudying = !studying;
                  await toggleStudyWordbook(wb.id);
                  if (nextStudying) await setCurrentStudyWordbook?.(wb.id);
                }}>
                  <div className="wb-name">
                    {wb.name}
                    {wb.builtin && <span className="tag">{t("wordbooks.builtin")}</span>}
                    {studying && <span className="tag tag-accent"><IconCheck size={12} /> {t("wordbooks.inStudy")}</span>}
                  </div>
                  <div className="muted small">
                    {wb.entries.length} 词{wb.author ? " · " + wb.author : ""}
                  </div>
                </button>
                <div className="wb-actions">
                  <button className="icon-btn" title={t("wordbooks.exportBook")} onClick={() => onExport(wb.id)}>
                    <IconDownload />
                  </button>
                  {!wb.builtin && (
                    <button
                      className="icon-btn danger"
                      title={t("wordbooks.deleteBook")}
                      onClick={() => {
                        if (confirm(t("common.confirmDeleteBook", { name: wb.name }))) {
                          removeWordbook(wb.id);
                        }
                      }}
                    >
                      <IconTrash />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <section className="card">
        <div className="card-title">{t("wordbooks.makeShare")}</div>
        <p className="muted small">
          {t("wordbooks.makeShareDesc", { fmt: "{ id, name, fields, words:[[...]] }" })}
        </p>
      </section>
    </div>
  );
}
