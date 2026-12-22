// Tüm sesler tarayıcıda üretilir, indirilecek dosya yoktur.
let ctx = null;
let muted = false;
try { muted = localStorage.getItem('m45:muted') === '1'; } catch { /* depolama kapalı */ }

export function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state === 'suspended') ctx.resume();
}
export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  try { localStorage.setItem('m45:muted', v ? '1' : '0'); } catch { /* depolama kapalı */ }
}

function tone(freq, at, length, { type = 'triangle', gain = 0.16, to } = {}) {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  vol.gain.setValueAtTime(gain, t);
  vol.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(vol).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length);
}

const SOUNDS = {
  correct: () => { tone(660, 0, 0.12); tone(990, 0.09, 0.22); },
  wrong: () => tone(180, 0, 0.22, { type: 'sawtooth', gain: 0.09, to: 110 }),
  pass: () => tone(520, 0, 0.18, { to: 300 }),
  turn: () => tone(440, 0, 0.09, { gain: 0.1 }),
  tick: () => tone(1100, 0, 0.05, { type: 'square', gain: 0.05 }),
  count: () => tone(500, 0, 0.1),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.3)),
  lose: () => [440, 370, 294].forEach((f, i) => tone(f, i * 0.18, 0.35)),
};
export function play(name) {
  if (!muted && ctx?.state === 'running') SOUNDS[name]();
}
