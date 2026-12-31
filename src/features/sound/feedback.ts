import wrongUrl from "@/assets/answer-wrong.wav";

let context: AudioContext | undefined;
let active: GainNode | undefined;
const wrong = new Audio(wrongUrl);
wrong.preload = "auto";
wrong.volume = 0.4;

export function stopFeedback() {
  active?.disconnect();
  active = undefined;
  wrong.pause();
}

function ding(ctx: AudioContext, output: AudioNode) {
  const now = ctx.currentTime;
  function partial(hz: number, volume: number, length: number) {
    const tone = ctx.createOscillator();
    const envelope = ctx.createGain();
    tone.frequency.value = hz;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(volume, now + 0.003);
    envelope.gain.exponentialRampToValueAtTime(0.00005, now + length);
    tone.connect(envelope).connect(output);
    tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
    tone.start(now);
    tone.stop(now + length);
  }

  partial(1175, 0.135, 0.86);
  partial(1178, 0.032, 0.67);
  partial(2990, 0.042, 0.27);
  partial(4810, 0.017, 0.09);
}

export function playFeedback(correct: boolean) {
  try {
    stopFeedback();
    if (!correct) {
      wrong.currentTime = 0;
      void wrong.play().catch(() => {});
      return;
    }
    const ctx = context ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    active = ctx.createGain();
    active.connect(ctx.destination);
    ding(ctx, active);
  } catch {
    // 声音设备不可用时保留视觉反馈。
  }
}
