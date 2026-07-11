/** Procedurally synthesised "wooden piece" sounds via the Web Audio API — no
 *  audio assets, no copyright concerns. A soft knock for moves, a sharper,
 *  louder double-strike ("thwack") for captures. */

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let muted = false;

try {
  muted = localStorage.getItem('janggi_muted') === '1';
} catch {
  /* ignore */
}

export function isMuted(): boolean {
  return muted;
}
export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem('janggi_muted', value ? '1' : '0');
  } catch {
    /* ignore */
  }
}

function audio(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * 0.2), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noise = buf;
  return buf;
}

interface Knock {
  freq: number;
  dur: number;
  gain: number;
  noiseFreq: number;
  noiseGain: number;
  noiseDur: number;
  delay?: number;
}

function knock(c: AudioContext, k: Knock) {
  const t = c.currentTime + (k.delay ?? 0);

  // Woody body: a quick pitch-dropping triangle thump.
  const osc = c.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(k.freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, k.freq * 0.5), t + k.dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(k.gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + k.dur);
  osc.connect(g).connect(c.destination);
  osc.start(t);
  osc.stop(t + k.dur + 0.02);

  // Transient click: band-passed noise burst for the "tak" attack.
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = k.noiseFreq;
  bp.Q.value = 0.9;
  const ng = c.createGain();
  ng.gain.setValueAtTime(k.noiseGain, t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + k.noiseDur);
  src.connect(bp).connect(ng).connect(c.destination);
  src.start(t);
  src.stop(t + k.noiseDur + 0.02);
}

/** Soft wooden "tok" when a piece is placed. */
export function playMove(): void {
  const c = audio();
  if (!c) return;
  knock(c, { freq: 220, dur: 0.11, gain: 0.22, noiseFreq: 1400, noiseGain: 0.1, noiseDur: 0.045 });
}

/** Louder, sharper double-strike "thwack" when a piece is captured. */
export function playCapture(): void {
  const c = audio();
  if (!c) return;
  knock(c, { freq: 300, dur: 0.06, gain: 0.28, noiseFreq: 3200, noiseGain: 0.32, noiseDur: 0.05 });
  knock(c, {
    freq: 150,
    dur: 0.16,
    gain: 0.4,
    noiseFreq: 2000,
    noiseGain: 0.22,
    noiseDur: 0.07,
    delay: 0.035,
  });
}
