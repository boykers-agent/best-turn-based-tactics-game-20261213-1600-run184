// WebAudio synth: sonar pings, harpoon thunks, bubble ambience. No assets.
let ctx = null, muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.12, slide = 0, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, gain = 0.1, freq = 800, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay, len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination); src.start(t);
}
export const sfx = {
  select: () => tone(880, 0.09, 'sine', 0.06),
  move: () => { noise(0.18, 0.05, 500); tone(220, 0.15, 'sine', 0.03, 120); },
  shoot: () => { tone(1400, 0.16, 'square', 0.05, -1100); noise(0.1, 0.06, 2000); },
  hit: () => { noise(0.16, 0.14, 700); tone(140, 0.18, 'triangle', 0.14, -70); },
  crit: () => { noise(0.22, 0.18, 1200); tone(90, 0.3, 'sawtooth', 0.12, -40); tone(1560, 0.2, 'sine', 0.08, 600, 0.03); },
  miss: () => tone(600, 0.14, 'sine', 0.05, -320),
  heal: () => { tone(523, 0.22, 'sine', 0.07); tone(784, 0.3, 'sine', 0.07, 0, 0.1); },
  sonar: () => { tone(1180, 0.5, 'sine', 0.1, -500); tone(1180, 0.4, 'sine', 0.05, -500, 0.22); },
  slam: () => { noise(0.3, 0.2, 400); tone(65, 0.35, 'sine', 0.2, -25); },
  die: () => tone(340, 0.45, 'triangle', 0.1, -260),
  hatch: () => { noise(0.2, 0.1, 900); tone(700, 0.25, 'square', 0.05, 500, 0.05); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'sine', 0.09, 0, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, 0, i * 0.16)),
  bubble: () => tone(300 + Math.random() * 500, 0.12, 'sine', 0.015, 240),
};
