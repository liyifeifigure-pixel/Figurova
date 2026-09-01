export type SpeakResult = { ok: boolean; reason: string };

type FiwordsApi = {
  speak?: (text: string, rate: number) => void | Promise<unknown>;
};

function getFiwords(): FiwordsApi | undefined {
  return (window as unknown as { fiwords?: FiwordsApi }).fiwords;
}

let voices: SpeechSynthesisVoice[] = [];

function loadVoices() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  voices = window.speechSynthesis.getVoices() || [];
}

// 渲染进程直接调用 speechSynthesis 在 Electron/Windows 下会卡死，因此 Electron 环境走 IPC。
if (typeof window !== "undefined" && window.speechSynthesis && !getFiwords()) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

function isCJK(text: string): boolean {
  return /[㐀-䶿一-鿿豈-﫿]/.test(text);
}

function pickEnglishVoice(): SpeechSynthesisVoice | null {
  const en = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("en"));
  if (en.length === 0) return null;
  return en.find((v) => v.lang.toLowerCase() === "en-us") ?? en[0];
}

export function hasEnglishVoice(): boolean {
  return pickEnglishVoice() !== null;
}

export async function speak(text: string, opts?: { rate?: number }): Promise<SpeakResult> {
  const word = (text || "").trim();
  if (!word) return { ok: false, reason: "empty" };
  if (isCJK(word)) return { ok: false, reason: "cjk-skipped" };
  const rate = Math.max(0.5, Math.min(2, opts?.rate ?? 1));

  // 1) Electron IPC
  const fi = getFiwords();
  if (fi && typeof fi.speak === "function") {
    try {
      const r = fi.speak(word, rate);
      return Promise.resolve(r as SpeakResult | undefined).then(
        (res) => res ?? { ok: true, reason: "" },
        () => ({ ok: false, reason: "ipc-failed" }),
      );
    } catch {
      return { ok: false, reason: "ipc-throw" };
    }
  }

  // 2) Capacitor native
  try {
    const { nativeSpeak } = await import("./fi_tts");
    if (await nativeSpeak(word, rate)) return { ok: true, reason: "" };
  } catch { /* not Capacitor */ }

  // 3) Web Speech API fallback
  if (typeof window !== "undefined" && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(word);
      u.lang = "en-US";
      u.rate = rate;
      const v = pickEnglishVoice();
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
      return { ok: true, reason: "" };
    } catch {
      return { ok: false, reason: "web-speech-failed" };
    }
  }
  return { ok: false, reason: "no-tts" };
}
