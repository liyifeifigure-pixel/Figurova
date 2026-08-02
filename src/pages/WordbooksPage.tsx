import { useState } from "react";
import type { FiwordsData } from "../hooks/useFiwords";
import { serializeWordbook } from "../lib/storage/io";
import { downloadText, pickTextFile } from "../lib/file";
import { IconCheck, IconUpload, IconDownload, IconTrash } from "../components/Icons";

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
  const { wordbooks, activeWordbook, selectWordbook, addWordbook, removeWordbook } = data;
  const [msg, setMsg] = useState<string>("");

  const onImport = async () => {
    setMsg("");
    const picked = await pickTextFile();
    if (!picked) return;
    try {
      const fmt = detectFormat(picked.name);
      const wb = await addWordbook(picked.text, fmt);
      setMsg(`已导入「${wb.name}」（${wb.entries.length} 词）`);
    } catch (err: any) {
      setMsg("导入失败：" + (err?.message ?? "格式无法识别"));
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
        <div className="page-title">词库</div>
        <button className="btn btn-primary" onClick={onImport}>
          <IconUpload /> 导入词库
        </button>
      </header>

      {msg && <div className="banner">{msg}</div>}

      <div className="card">
        <div className="card-title">我的词库（{wordbooks.length}）</div>
        <div className="wb-list">
          {wordbooks.map((wb) => {
            const active = wb.id === activeWordbook?.id;
            return (
              <div className={"wb-item" + (active ? " active" : "")} key={wb.id}>
                <button className="wb-main" onClick={() => selectWordbook(wb.id)}>
                  <div className="wb-name">
                    {wb.name}
                    {wb.builtin && <span className="tag">内置</span>}
                    {active && <span className="tag tag-accent"><IconCheck size={12} /> 使用中</span>}
                  </div>
                  <div className="muted small">
                    {wb.entries.length} 词{wb.author ? " · " + wb.author : ""}
                  </div>
                </button>
                <div className="wb-actions">
                  <button className="icon-btn" title="导出词库文件" onClick={() => onExport(wb.id)}>
                    <IconDownload />
                  </button>
                  {!wb.builtin && (
                    <button
                      className="icon-btn danger"
                      title="删除词库"
                      onClick={() => {
                        if (confirm(`确定删除词库「${wb.name}」？该词库的学习进度也会一并删除。`)) {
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
        <div className="card-title">制作与分享</div>
        <p className="muted small">
          词库为开放 JSON 格式：<code>{'{ id, name, fields, words:[[...]] }'}</code>，
          也支持 CSV / TSV / TXT 导入。「导出词库」生成可分享的词库文件；
          「记忆文件」（见设置）才是你的学习账号。
        </p>
      </section>
    </div>
  );
}
