import { useWordbooks } from "@/stores/wordbooks";

/**
 * 用系统语音合成朗读单词。
 *
 * Chromium / WebView2 里 cancel() 与 speak() 落在同一个 tick 时，新句子会被吞掉，
 * 表现就是「第一次点有声音，之后再点没反应」。所以 cancel 之后隔一拍再 speak，
 * 并且把这一拍内的重复调用合并掉，连点也只读一遍。
 */

/** 缓存的英文音色：系统默认音色可能是中文，读英文词会很怪 */
let voice: SpeechSynthesisVoice | null = null;
/** 待朗读的那一拍；新的一次朗读会顶掉还没出声的旧请求 */
let pending: number | null = null;

function synth(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  return window.speechSynthesis;
}

function englishVoice(s: SpeechSynthesis): SpeechSynthesisVoice | null {
  const list = s.getVoices();
  if (voice && list.includes(voice)) return voice;
  voice =
    list.find((v) => /^en[-_]us/i.test(v.lang)) ??
    list.find((v) => /^en/i.test(v.lang)) ??
    null;
  return voice;
}

if (typeof window !== "undefined") {
  // 音色是异步加载的，加载完清掉缓存，下次朗读重新挑
  window.speechSynthesis?.addEventListener?.("voiceschanged", () => {
    voice = null;
  });
}

const IS_ANDROID = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

/**
 * 原生朗读的诊断状态，供设置页显示。
 * 取值：pending / engine / ready / ready-lang / spoke-0 / spoke--1
 */
export function ttsHealth(): string {
  const state = (window as unknown as { __figurovaTtsStatus?: string }).__figurovaTtsStatus;
  return typeof state === "string" && state.length > 0 ? state : "pending";
}

export function speakWord(word: string): void {
  const { speechVolume, speechRate } = useWordbooks.getState().settings;
  const rate = Math.min(1.5, Math.max(0.5, speechRate));
  const volume = Math.min(1, Math.max(0, speechVolume));

  if (IS_ANDROID) {
    // 不用 JS 桥（注入在页面加载后才调用，页面里拿不到）：
    // 写进队列，原生每 250ms 用 evaluateJavascript 来取，与注入时机无关。
    (window as unknown as { __figurovaTtsQueue?: string }).__figurovaTtsQueue = JSON.stringify({
      t: word,
      r: rate,
      v: volume,
    });
    return;
  }

  const s = synth();
  if (!s) return;

  s.cancel();
  if (pending !== null) window.clearTimeout(pending);

  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = "en-US";
  utterance.volume = volume;
  utterance.rate = rate;
  const v = englishVoice(s);
  if (v) utterance.voice = v;

  pending = window.setTimeout(() => {
    pending = null;
    // 上一次朗读被打断后引擎可能停在暂停态，继续一下才出得了声
    if (s.paused) s.resume();
    s.speak(utterance);
  }, 60);
}
