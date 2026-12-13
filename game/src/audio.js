// Emberfall Tactics sound: everything synthesised with WebAudio.
// A low ember drone under plucked notes, plus one-shot effects.
// Starts on the first user gesture; M or the speaker button mutes.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let step = 0;

const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
const MELODY = [0, 2, 4, 3, 2, 1, 2, 0, 0, 2, 4, 6, 4, 3, 2, 1];

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return true;
}

function tone(freq, dur, type = 'sine', gain = 0.18, slideTo = null, delay = 0) {
  if (!ensure()) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise(dur, gain = 0.12, freq = 900, delay = 0) {
  if (!ensure()) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t);
}

export function startMusic() {
  if (!ensure() || musicTimer) return;
  if (ctx.state === 'suspended') ctx.resume();
  const tick = () => {
    if (!muted) {
      const note = SCALE[MELODY[step % MELODY.length]];
      tone(note, 0.9, 'triangle', 0.055);
      if (step % 4 === 0) tone(110, 1.8, 'sine', 0.07);
      if (step % 8 === 4) tone(164.81, 1.6, 'sine', 0.045);
      step += 1;
    }
    musicTimer = setTimeout(tick, 620);
  };
  tick();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

export const sfx = {
  select: () => tone(660, 0.08, 'triangle', 0.08),
  move: () => { noise(0.12, 0.05, 500); tone(196, 0.1, 'triangle', 0.05); },
  bow: () => { noise(0.18, 0.1, 2400); tone(880, 0.16, 'sawtooth', 0.03, 440); },
  melee: () => { noise(0.1, 0.14, 700); tone(140, 0.14, 'square', 0.06, 70); },
  fire: () => { noise(0.45, 0.16, 600); tone(220, 0.4, 'sawtooth', 0.05, 55); },
  heal: () => { tone(523.25, 0.3, 'sine', 0.1); tone(783.99, 0.4, 'sine', 0.09, null, 0.1); },
  hurt: () => tone(180, 0.16, 'square', 0.07, 90),
  death: () => { tone(320, 0.5, 'triangle', 0.12, 60); noise(0.4, 0.08, 400); },
  guard: () => tone(392, 0.25, 'triangle', 0.1),
  turn: () => { tone(329.63, 0.18, 'triangle', 0.09); tone(493.88, 0.24, 'triangle', 0.09, null, 0.12); },
  enemyTurn: () => { tone(164.81, 0.3, 'sawtooth', 0.05); tone(155.56, 0.34, 'sawtooth', 0.05, null, 0.16); },
  win: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.55, 'triangle', 0.12, null, i * 0.14)),
  lose: () => [392, 329.63, 261.63, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.11, null, i * 0.18)),
  deny: () => tone(147, 0.14, 'square', 0.06),
};
