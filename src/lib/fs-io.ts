/** Android 通过系统文件选择器保存，桌面保留文件访问 API。 */
type ExportRequest = {
  name: string;
  text: string;
  claimed: boolean;
  finish: (file: string | null, error?: string) => void;
};
declare global {
  interface Window { __figurovaExport?: ExportRequest }
}

function saveAndroid(name: string, text: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    if (window.__figurovaExport) return reject(new Error("已有文件正在导出"));
    const request: ExportRequest = {
      name, text, claimed: false,
      finish(file, error) {
        clearTimeout(timer);
        delete window.__figurovaExport;
        if (error) reject(new Error(error));
        else resolve(file);
      },
    };
    const timer = window.setTimeout(() => {
      if (!request.claimed) request.finish(null, "无法打开系统保存窗口，请重试");
    }, 8000);
    window.__figurovaExport = request;
  });
}

interface WritableLike {
  write: (data: Blob | string) => Promise<void>;
  close: () => Promise<void>;
}

interface SaveHandleLike {
  name?: string;
  createWritable: () => Promise<WritableLike>;
}

interface OpenHandleLike {
  getFile: () => Promise<File>;
}

type SavePicker = (opts?: {
  suggestedName?: string;
  types?: { description: string; accept: Record<string, string[]> }[];
}) => Promise<SaveHandleLike>;

type OpenPicker = (opts?: {
  multiple?: boolean;
  types?: { description: string; accept: Record<string, string[]> }[];
}) => Promise<OpenHandleLike[]>;

const JSON_TYPES = [{ description: "JSON 备份", accept: { "application/json": [".json"] } }];

function savePicker(): SavePicker | undefined {
  return (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
}

function openPicker(): OpenPicker | undefined {
  return (window as unknown as { showOpenFilePicker?: OpenPicker }).showOpenFilePicker;
}

/** 保存文本；返回 null 表示用户主动取消 */
export async function saveTextFile(name: string, text: string): Promise<string | null> {
  if (/Android/i.test(navigator.userAgent) && "__TAURI_INTERNALS__" in window) return saveAndroid(name, text);
  const picker = savePicker();
  if (picker) {
    try {
      const handle = await picker({ suggestedName: name, types: JSON_TYPES });
      const writable = await handle.createWritable();
      await writable.write(new Blob([text], { type: "application/json" }));
      await writable.close();
      return handle.name ?? name;
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return null;
      // 其它错误退回下载，别把用户卡在这里
    }
  }

  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 立刻 revoke 会把下载掐断，留一段时间
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}

/** 选一个 JSON 文件并读出文本；返回 null 表示取消 */
export async function pickTextFile(): Promise<string | null> {
  const picker = openPicker();
  if (picker) {
    try {
      const [handle] = await picker({ multiple: false, types: JSON_TYPES });
      if (!handle) return null;
      return await (await handle.getFile()).text();
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return null;
    }
  }

  return new Promise<string | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      void file.text().then(resolve, () => resolve(null));
    };
    input.click();
  });
}
