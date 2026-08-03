// 查词小窗的全局状态（轻量发布订阅），跨端可用：桌面/安卓都渲染为应用内浮动小窗。
type Listener = () => void;

let open = false;
let initialWord = "";

const listeners = new Set<Listener>();

export function openLookup(word = ""): void {
  initialWord = word;
  open = true;
  emit();
}

export function closeLookup(): void {
  open = false;
  emit();
}

export function getLookupState(): { open: boolean; initialWord: string } {
  return { open, initialWord };
}

export function subscribeLookup(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function emit(): void {
  listeners.forEach((l) => l());
}
