/**
 * 文本文件的保存与选择。
 *
 * 优先用 File System Access API（原生“另存为 / 打开”对话框）；
 * 不可用时退回浏览器下载和 <input type="file">，
 * 两条路都不依赖任何原生插件，现有的 exe 直接就能用。
 */

interface WritableLike {
  write: (data: Blob | string) => Promise<void>;
  close: () => Promise<void>;
}

interface SaveHandleLike {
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

/** 保存文本；返回 false 表示用户主动取消 */
export async function saveTextFile(name: string, text: string): Promise<boolean> {
  const picker = savePicker();
  if (picker) {
    try {
      const handle = await picker({ suggestedName: name, types: JSON_TYPES });
      const writable = await handle.createWritable();
      await writable.write(new Blob([text], { type: "application/json" }));
      await writable.close();
      return true;
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return false;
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
  return true;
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
