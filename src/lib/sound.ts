// 挑战反馈音效：Web Audio 实时合成，零资源文件、完全离线。
// 选对 = 高频铃声音（清脆"叮~"）；选错 = 低沉下行音。

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    // 浏览器要求音频上下文在用户手势后才能发声
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function tone(c: AudioContext, freq: number, start: number, dur: number, type: OscillatorType, peak: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t0 = c.currentTime + start;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

/** 选对：高频铃声「叮~」——极快起音 + 金属泛音 + 延音余韵 */
export function playCorrect() {
  const c = getCtx();
  if (!c) return;
  const t0 = c.currentTime;
  // 基频 G6 + 高八度泛音，营造清脆铃声感
  const partials = [
    { f: 1568.0, gain: 0.22, dur: 0.55 }, // G6 主音，延音余韵
    { f: 3136.0, gain: 0.08, dur: 0.32 }, // G7 泛音
    { f: 4704.0, gain: 0.035, dur: 0.2 }, // G8 泛音，点亮音色
  ];
  for (const p of partials) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = p.f;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(p.gain, t0 + 0.004); // 极快起音，像敲击
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.dur); // 平滑衰减留「~」余韵
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + p.dur + 0.02);
  }
}

/** 选错：低沉短促下行音（噗） */
export function playWrong() {
  const c = getCtx();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sawtooth";
  const t0 = c.currentTime;
  o.frequency.setValueAtTime(200, t0);
  o.frequency.exponentialRampToValueAtTime(110, t0 + 0.22);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + 0.3);
}
