import type { AudioClient } from './AudioManager';

/**
 * Cozy background music, composed on the fly: soft pad chords, a gentle bass and a plucked
 * melody that wanders over a pentatonic scale, with an echo. Each piece lasts about a minute,
 * then the music rests for a while so the valley's own sounds come through. Evenings and nights
 * switch to a slower music-box mood.
 *
 * No audio files: everything is synthesised with Web Audio, scheduled a little ahead of time.
 */

const BEATS_PER_BAR = 4;
const BARS_PER_PIECE = 16;
/** Semitones of the major scale. */
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** Melody notes: major pentatonic degrees (indices into MAJOR). */
const PENTA = [0, 1, 2, 4, 5];

/** Chord progressions as scale degrees (0 = I, 5 = vi …). */
const DAY_PROGRESSIONS = [
  [0, 5, 3, 4],
  [0, 3, 5, 4],
  [5, 3, 0, 4],
  [0, 2, 3, 3],
  [3, 0, 4, 5],
];
const NIGHT_PROGRESSIONS = [
  [3, 0, 5, 4],
  [0, 5, 1, 4],
  [5, 2, 3, 0],
];
/** Keys (MIDI root) the pieces move between. */
const KEYS = [62, 60, 65, 67];

const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

interface Piece {
  readonly key: number;
  readonly progression: readonly number[];
  readonly beat: number;
  readonly night: boolean;
  readonly rand: () => number;
  melodyDegree: number;
}

export class Music implements AudioClient {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private echoIn: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private piece: Piece | null = null;
  private bar = 0;
  private nextBarTime = 0;
  private restUntil = 0;
  private night = false;
  private seed = (Date.now() % 100000) + 1;

  /** Evening and night music is slower and quieter. */
  setNight(night: boolean): void {
    this.night = night;
  }

  start(ctx: AudioContext, out: GainNode): void {
    this.ctx = ctx;
    this.out = out;
    // Echo: a feedback delay, darkened a little on each repeat.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.42;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    this.echoIn = ctx.createGain();
    this.echoIn.gain.value = 0.35;
    this.echoIn.connect(delay);
    delay.connect(tone).connect(feedback).connect(delay);
    tone.connect(out);
    // Start with a short pause after the player taps in.
    this.restUntil = ctx.currentTime + 4;
    this.timer = setInterval(() => this.schedule(), 200);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Schedules everything due in the next ~0.6 s. */
  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (!this.piece) {
      if (now < this.restUntil) return;
      this.newPiece(now + 0.1);
    }
    const p = this.piece!;
    while (this.nextBarTime < now + 0.6) {
      if (this.bar >= BARS_PER_PIECE) {
        // A breather between pieces: let the birds and the wind be heard.
        this.piece = null;
        this.restUntil = this.nextBarTime + 3 + 18 + p.rand() * 22;
        this.endChord(p, this.nextBarTime);
        return;
      }
      this.playBar(p, this.bar, this.nextBarTime);
      this.nextBarTime += p.beat * BEATS_PER_BAR;
      this.bar++;
    }
  }

  private newPiece(at: number): void {
    const rand = rng(this.seed++ * 7919);
    const night = this.night;
    const progs = night ? NIGHT_PROGRESSIONS : DAY_PROGRESSIONS;
    this.piece = {
      key: KEYS[Math.floor(rand() * KEYS.length)]!,
      progression: progs[Math.floor(rand() * progs.length)]!,
      beat: night ? 60 / 58 : 60 / (68 + Math.floor(rand() * 8)),
      night,
      rand,
      melodyDegree: 2,
    };
    this.bar = 0;
    this.nextBarTime = at;
  }

  /** Scale degree → MIDI note in the piece's key. */
  private note(p: Piece, degree: number, octave: number): number {
    const o = Math.floor(degree / 7);
    const d = ((degree % 7) + 7) % 7;
    return p.key + MAJOR[d]! + 12 * (o + octave);
  }

  private playBar(p: Piece, bar: number, t: number): void {
    const chord = p.progression[bar % p.progression.length]!;
    const barLen = p.beat * BEATS_PER_BAR;
    // Fade in over the first bars and out over the last ones.
    const shape = Math.min(1, (bar + 1) / 3, (BARS_PER_PIECE - bar) / 3);
    const lastBar = bar === BARS_PER_PIECE - 1;

    // Pad: the chord's triad, slow attack, held for the bar.
    for (const step of [0, 2, 4]) {
      const m = this.note(p, chord + step, -1);
      this.pad(mtof(m), t, barLen * 1.05, 0.03 * shape * (p.night ? 0.8 : 1));
    }
    // Bass: the root on beats 1 and 3.
    const root = mtof(this.note(p, chord, -2));
    this.pluck(root, t, barLen * 0.5, 0.09 * shape, 'sine', false);
    if (!lastBar) this.pluck(root, t + p.beat * 2, barLen * 0.45, 0.06 * shape, 'sine', false);

    // Melody: a wandering line, more notes in the middle of the piece.
    const density = p.night ? 0.32 : 0.5;
    for (let beat = 0; beat < BEATS_PER_BAR * 2; beat++) {
      const onBeat = beat % 2 === 0;
      const chance = onBeat ? density : density * 0.35;
      if (lastBar && beat > 0) break;
      if (p.rand() > chance * (0.5 + 0.5 * shape)) continue;
      // Step up or down the pentatonic scale; lean towards chord tones on the downbeat.
      const stepTo = p.melodyDegree + (p.rand() < 0.5 ? -1 : 1) * (p.rand() < 0.75 ? 1 : 2);
      p.melodyDegree = Math.max(0, Math.min(9, stepTo));
      const idx = p.melodyDegree;
      const degree = PENTA[idx % 5]! + 7 * Math.floor(idx / 5);
      let m = this.note(p, degree, p.night ? 1 : 0);
      if (beat === 0) m = this.note(p, chord + (p.rand() < 0.5 ? 2 : 4), p.night ? 1 : 0);
      const time = t + (beat / 2) * p.beat + (p.rand() - 0.5) * 0.015;
      if (p.night) this.musicBox(mtof(m), time, 0.07 * shape);
      else this.pluck(mtof(m), time, p.beat * 1.6, 0.07 * shape, 'triangle', true);
    }
  }

  private endChord(p: Piece, t: number): void {
    const root = p.progression[0]!;
    for (const step of [0, 2, 4, 7]) this.pad(mtof(this.note(p, root + step, -1)), t, 4, 0.025);
  }

  private pad(freq: number, t: number, dur: number, gain: number): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.9, dur * 0.4));
    g.gain.setValueAtTime(gain, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    for (const detune of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      o.detune.value = detune;
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.7);
    }
    f.connect(g).connect(this.out!);
  }

  private pluck(
    freq: number,
    t: number,
    dur: number,
    gain: number,
    wave: OscillatorType,
    echo: boolean,
  ): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.value = freq;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(Math.min(freq * 6, 5000), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.5, 200), t + dur);
    o.connect(f).connect(g).connect(this.out!);
    if (echo) g.connect(this.echoIn!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** A music-box note: a bright sine with a faint octave, ringing out. */
  private musicBox(freq: number, t: number, gain: number): void {
    const ctx = this.ctx!;
    for (const [mult, amp] of [
      [1, 1],
      [2, 0.25],
      [3, 0.08],
    ] as const) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8 / mult);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * mult;
      o.connect(g).connect(this.out!);
      if (mult === 1) g.connect(this.echoIn!);
      o.start(t);
      o.stop(t + 1.9 / mult);
    }
  }
}
