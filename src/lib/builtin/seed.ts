import { normalizeWordbook } from "@/lib/wordbook/parse";
import type { Wordbook } from "@/lib/types";

/** 内置词库清单（放在 public/wordbooks/，随 exe 的 web/ 目录一起分发） */
const BASE = "/wordbooks";

interface Manifest {
  version: number;
  files: string[];
}

export interface BuiltinBundle {
  manifest: Manifest;
  books: Wordbook[];
}

/** 只读清单（几百字节），用来判断是否需要重新播种 */
export async function loadManifest(): Promise<Manifest> {
  const raw = await fetchJson<Partial<Manifest>>(`${BASE}/index.json`);
  if (!Array.isArray(raw.files) || !raw.files.length) {
    throw new Error("内置词库清单为空");
  }
  return { version: Number(raw.version ?? 1), files: raw.files.map(String) };
}

/** 拉取并解析全部内置词库，order 取自清单顺序 */
export async function loadBuiltinWordbooks(manifest: Manifest): Promise<Wordbook[]> {
  return Promise.all(
    manifest.files.map(async (file, index) => {
      const raw = await fetchJson<unknown>(`${BASE}/${file}`);
      return { ...normalizeWordbook(raw, { builtin: true }), order: index };
    }),
  );
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`内置词库读取失败：${url}（HTTP ${res.status}）`);
  return (await res.json()) as T;
}