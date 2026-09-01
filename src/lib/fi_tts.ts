// 极简 TTS 桥（对应 android/app/src/main/java/com/figurova/app/tts/FiTtsPlugin.java）。
// 供 sound_speak.ts 在安卓原生环境动态 import 调用，避免第三方 TTS 插件的白屏问题。
import { registerPlugin } from "@capacitor/core";

interface FiTtsPlugin {
  speak(options: { text: string; rate: number }): Promise<{ ok: boolean }>;
  stop(): Promise<void>;
}

const FiTts = registerPlugin<FiTtsPlugin>("FiTts");

/** 调安卓原生 TTS 朗读英文；成功返回 true，失败/非原生环境返回 false */
export async function nativeSpeak(text: string, rate: number): Promise<boolean> {
  try {
    const r = await FiTts.speak({ text, rate });
    return r.ok === true;
  } catch {
    return false;
  }
}

export async function nativeStop(): Promise<void> {
  try {
    await FiTts.stop();
  } catch {
    /* 忽略 */
  }
}
