/**
 * Sound effects synthesised with Web Audio: no audio files to download, tiny, and each play is
 * slightly varied so repeated chops don't sound mechanical. Placeholder sounds until real
 * recordings arrive in the audio pass; the `play(name)` API stays the same.
 *
 * iOS only allows audio after a user gesture: the context is created and resumed on the first
 * touch or key press (and again after the app returns from the background).
 */

export type SfxName =
  | 'swing'
  | 'chop'
  | 'treeCreak'
  | 'treeLand'
  | 'stone'
  | 'stoneBreak'
  | 'pickup'
  | 'berries'
  | 'twig'
  | 'deny'
  | 'respawn'
  | 'open'
  | 'close'
  | 'till'
  | 'plant'
  | 'water'
  | 'harvest'
  | 'refill'
  | 'grow'
  | 'cast'
  | 'plop'
  | 'nibble'
  | 'bite'
  | 'reelHit'
  | 'reelPerfect'
  | 'reelMiss'
  | 'reelIn'
  | 'splash'
  | 'catch'
  | 'catchRare'
  | 'escape'
  | 'select'
  | 'rotate'
  | 'place'
  | 'hammer'
  | 'buildDone'
  | 'demolish'
  | 'chestOpen'
  | 'chestClose';

type Ctx = AudioContext;

interface NoiseOpts {
  readonly at?: number;
  readonly dur: number;
  readonly type: BiquadFilterType;
  readonly freq: number;
  readonly freqEnd?: number;
  readonly q?: number;
  readonly gain: number;
  readonly attack?: number;
}

interface ToneOpts {
  readonly at?: number;
  readonly dur: number;
  readonly wave: OscillatorType;
  readonly freq: number;
  readonly freqEnd?: number;
  readonly gain: number;
  readonly attack?: number;
  readonly lowpass?: number;
}

export class AudioManager {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private enabled = true;
  private volume = 0.8;

  constructor() {
    window.addEventListener('pointerdown', this.unlock, { capture: true });
    window.addEventListener('keydown', this.unlock, { capture: true });
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? this.volume : 0;
  }

  /** Creates/resumes the audio context; must run inside a user gesture on iOS. */
  readonly unlock = (): void => {
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? this.volume : 0;
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 1);
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') void this.ctx.resume();
    } catch {
      /* audio is optional */
    }
  };

  private readonly onVisibility = (): void => {
    if (!this.ctx) return;
    if (document.hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  };

  play(name: SfxName, intensity = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const v = 1 + (Math.random() - 0.5) * 0.12; // ±6 % pitch variation
    const g = intensity;
    switch (name) {
      case 'swing':
        this.noiseBurst({
          dur: 0.17,
          type: 'bandpass',
          freq: 450 * v,
          freqEnd: 1900 * v,
          q: 1.1,
          gain: 0.1 * g,
          attack: 0.06,
        });
        break;
      case 'chop':
        this.noiseBurst({ dur: 0.08, type: 'bandpass', freq: 1150 * v, q: 1.4, gain: 0.55 * g });
        this.noiseBurst({ dur: 0.05, type: 'lowpass', freq: 420, gain: 0.45 * g });
        this.tone({ dur: 0.13, wave: 'triangle', freq: 200 * v, freqEnd: 105, gain: 0.4 * g });
        break;
      case 'treeCreak':
        this.tone({
          dur: 0.95,
          wave: 'sawtooth',
          freq: 92 * v,
          freqEnd: 58,
          gain: 0.09,
          attack: 0.15,
          lowpass: 520,
        });
        this.tone({
          at: 0.25,
          dur: 0.6,
          wave: 'sawtooth',
          freq: 130 * v,
          freqEnd: 84,
          gain: 0.05,
          attack: 0.1,
          lowpass: 700,
        });
        break;
      case 'treeLand':
        this.noiseBurst({ dur: 0.6, type: 'lowpass', freq: 280, gain: 0.75, attack: 0.004 });
        this.tone({ dur: 0.55, wave: 'sine', freq: 72, freqEnd: 38, gain: 0.6 });
        this.noiseBurst({
          at: 0.03,
          dur: 0.75,
          type: 'highpass',
          freq: 3200,
          gain: 0.08,
          attack: 0.05,
        });
        break;
      case 'stone':
        this.noiseBurst({ dur: 0.035, type: 'highpass', freq: 2400, gain: 0.4 * g });
        for (const [f, d] of [
          [1240, 0.2],
          [1870, 0.14],
          [2710, 0.09],
        ] as const)
          this.tone({ dur: d, wave: 'sine', freq: f * v, gain: 0.11 * g });
        break;
      case 'stoneBreak':
        this.noiseBurst({ dur: 0.32, type: 'bandpass', freq: 850 * v, q: 0.7, gain: 0.5 });
        this.noiseBurst({ at: 0.06, dur: 0.25, type: 'highpass', freq: 2600, gain: 0.12 });
        this.tone({ dur: 0.25, wave: 'sine', freq: 110, freqEnd: 60, gain: 0.3 });
        break;
      case 'pickup':
        this.tone({ dur: 0.13, wave: 'triangle', freq: 880 * v, gain: 0.12 });
        this.tone({ at: 0.075, dur: 0.18, wave: 'triangle', freq: 1320 * v, gain: 0.1 });
        break;
      case 'berries':
        this.tone({ dur: 0.07, wave: 'sine', freq: 520 * v, freqEnd: 920 * v, gain: 0.22 });
        this.tone({
          at: 0.06,
          dur: 0.07,
          wave: 'sine',
          freq: 600 * v,
          freqEnd: 1050 * v,
          gain: 0.18,
        });
        break;
      case 'twig':
        this.noiseBurst({ dur: 0.05, type: 'bandpass', freq: 2600 * v, q: 2, gain: 0.3 });
        this.noiseBurst({ at: 0.04, dur: 0.12, type: 'highpass', freq: 4000, gain: 0.08 });
        break;
      case 'deny':
        this.tone({ dur: 0.08, wave: 'square', freq: 196, gain: 0.05, lowpass: 900 });
        this.tone({ at: 0.1, dur: 0.12, wave: 'square', freq: 147, gain: 0.05, lowpass: 900 });
        break;
      case 'respawn':
        this.tone({ dur: 0.45, wave: 'sine', freq: 1568 * v, gain: 0.04, attack: 0.02 });
        this.tone({ at: 0.08, dur: 0.5, wave: 'sine', freq: 2093 * v, gain: 0.03, attack: 0.02 });
        break;
      case 'till':
        this.noiseBurst({ dur: 0.1, type: 'lowpass', freq: 520 * v, gain: 0.55 });
        this.noiseBurst({
          at: 0.02,
          dur: 0.18,
          type: 'bandpass',
          freq: 700 * v,
          q: 0.8,
          gain: 0.22,
        });
        this.tone({ dur: 0.1, wave: 'triangle', freq: 150 * v, freqEnd: 80, gain: 0.25 });
        break;
      case 'plant':
        this.noiseBurst({ dur: 0.06, type: 'lowpass', freq: 900 * v, gain: 0.22 });
        this.tone({
          at: 0.05,
          dur: 0.12,
          wave: 'sine',
          freq: 660 * v,
          freqEnd: 990 * v,
          gain: 0.08,
        });
        break;
      case 'water':
        this.noiseBurst({
          dur: 0.5,
          type: 'bandpass',
          freq: 1700 * v,
          freqEnd: 950 * v,
          q: 1.6,
          gain: 0.16,
          attack: 0.06,
        });
        this.noiseBurst({
          at: 0.08,
          dur: 0.4,
          type: 'highpass',
          freq: 3500,
          gain: 0.05,
          attack: 0.05,
        });
        for (let i = 0; i < 3; i++)
          this.tone({
            at: 0.1 + i * 0.11,
            dur: 0.06,
            wave: 'sine',
            freq: (900 + Math.random() * 600) * v,
            freqEnd: 1600 * v,
            gain: 0.04,
          });
        break;
      case 'harvest':
        this.noiseBurst({ dur: 0.07, type: 'bandpass', freq: 1300 * v, q: 1.2, gain: 0.25 });
        this.tone({ dur: 0.1, wave: 'sine', freq: 330 * v, freqEnd: 620 * v, gain: 0.2 });
        break;
      case 'refill':
        for (let i = 0; i < 6; i++)
          this.tone({
            at: i * 0.09,
            dur: 0.08,
            wave: 'sine',
            freq: (380 + i * 70) * v,
            freqEnd: (520 + i * 80) * v,
            gain: 0.07,
          });
        this.noiseBurst({ dur: 0.6, type: 'lowpass', freq: 900, gain: 0.1, attack: 0.1 });
        break;
      case 'grow':
        this.tone({ dur: 0.18, wave: 'sine', freq: 1046 * v, gain: 0.025, attack: 0.01 });
        break;
      case 'cast':
        // The rod whips through the air, the line zings off the reel.
        this.noiseBurst({
          dur: 0.28,
          type: 'bandpass',
          freq: 900 * v,
          freqEnd: 3200 * v,
          q: 1.4,
          gain: 0.18 * g,
          attack: 0.08,
        });
        for (let i = 0; i < 7; i++)
          this.noiseBurst({
            at: 0.18 + i * 0.045,
            dur: 0.03,
            type: 'highpass',
            freq: 5000,
            gain: 0.04 * (1 - i / 8),
          });
        break;
      case 'plop':
        this.tone({ dur: 0.12, wave: 'sine', freq: 420 * v, freqEnd: 900 * v, gain: 0.22 * g });
        this.noiseBurst({ dur: 0.16, type: 'lowpass', freq: 1400 * v, gain: 0.14 * g });
        break;
      case 'nibble':
        this.tone({ dur: 0.06, wave: 'sine', freq: 620 * v, freqEnd: 980 * v, gain: 0.09 });
        break;
      case 'bite':
        this.noiseBurst({ dur: 0.3, type: 'lowpass', freq: 1800 * v, freqEnd: 600, gain: 0.34 });
        this.tone({ dur: 0.1, wave: 'sine', freq: 300 * v, freqEnd: 760 * v, gain: 0.25 });
        this.tone({ at: 0.05, dur: 0.22, wave: 'triangle', freq: 1568, gain: 0.07 });
        break;
      case 'reelHit':
        // A ratchet click that rises with each pull (intensity = progress 0–1).
        for (let i = 0; i < 4; i++)
          this.noiseBurst({
            at: i * 0.035,
            dur: 0.025,
            type: 'bandpass',
            freq: (2200 + g * 1400) * v,
            q: 4,
            gain: 0.22,
          });
        this.tone({ dur: 0.12, wave: 'triangle', freq: (520 + g * 400) * v, gain: 0.08 });
        break;
      case 'reelPerfect':
        this.tone({ dur: 0.12, wave: 'triangle', freq: 1046 * v, gain: 0.1 });
        this.tone({ at: 0.06, dur: 0.18, wave: 'triangle', freq: 1568 * v, gain: 0.09 });
        break;
      case 'reelMiss':
        // The line twangs under strain.
        this.tone({
          dur: 0.35,
          wave: 'sawtooth',
          freq: 140,
          freqEnd: 95,
          gain: 0.07,
          lowpass: 900,
        });
        this.noiseBurst({ dur: 0.18, type: 'lowpass', freq: 800, gain: 0.18 });
        break;
      case 'reelIn':
        for (let i = 0; i < 10; i++)
          this.noiseBurst({
            at: i * 0.05,
            dur: 0.025,
            type: 'bandpass',
            freq: 2600 * v,
            q: 4,
            gain: 0.12,
          });
        break;
      case 'splash':
        this.noiseBurst({
          dur: 0.45,
          type: 'lowpass',
          freq: 2600 * v,
          freqEnd: 500,
          gain: 0.4 * g,
          attack: 0.01,
        });
        this.noiseBurst({ at: 0.05, dur: 0.3, type: 'highpass', freq: 3000, gain: 0.08 * g });
        break;
      case 'catch':
        [523, 659, 784, 1046].forEach((f, i) =>
          this.tone({ at: i * 0.08, dur: 0.22, wave: 'triangle', freq: f, gain: 0.09 }),
        );
        break;
      case 'catchRare':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, i) =>
          this.tone({ at: i * 0.07, dur: 0.3, wave: 'triangle', freq: f, gain: 0.09 }),
        );
        this.tone({ at: 0.45, dur: 0.9, wave: 'sine', freq: 2093, gain: 0.05, attack: 0.02 });
        break;
      case 'escape':
        [392, 330, 262].forEach((f, i) =>
          this.tone({ at: i * 0.11, dur: 0.18, wave: 'triangle', freq: f, gain: 0.07 }),
        );
        this.noiseBurst({ dur: 0.3, type: 'lowpass', freq: 1500, gain: 0.2 });
        break;
      case 'open':
        this.tone({ dur: 0.08, wave: 'triangle', freq: 660, freqEnd: 880, gain: 0.07 });
        break;
      case 'select':
        this.tone({ dur: 0.05, wave: 'triangle', freq: 1250 * v, gain: 0.05 * g });
        this.noiseBurst({ dur: 0.02, type: 'bandpass', freq: 3200, q: 3, gain: 0.05 * g });
        break;
      case 'rotate':
        // A wooden click-clack.
        this.noiseBurst({ dur: 0.03, type: 'bandpass', freq: 1900 * v, q: 4, gain: 0.18 });
        this.noiseBurst({
          at: 0.06,
          dur: 0.03,
          type: 'bandpass',
          freq: 1500 * v,
          q: 4,
          gain: 0.14,
        });
        break;
      case 'place':
        // Timber set down on the ground.
        this.noiseBurst({ dur: 0.18, type: 'lowpass', freq: 380 * v, gain: 0.5 });
        this.tone({ dur: 0.2, wave: 'sine', freq: 110 * v, freqEnd: 70, gain: 0.3 });
        this.noiseBurst({ at: 0.02, dur: 0.12, type: 'bandpass', freq: 900, q: 1, gain: 0.12 });
        break;
      case 'hammer':
        // A nail struck into wood: sharp knock and a short ring.
        this.noiseBurst({ dur: 0.05, type: 'bandpass', freq: 2300 * v, q: 2.5, gain: 0.4 * g });
        this.tone({ dur: 0.09, wave: 'triangle', freq: 420 * v, freqEnd: 300, gain: 0.22 * g });
        this.tone({ dur: 0.16, wave: 'sine', freq: 2900 * v, gain: 0.035 * g });
        break;
      case 'buildDone':
        [392, 523, 659, 784].forEach((f, i) =>
          this.tone({ at: i * 0.07, dur: 0.26, wave: 'triangle', freq: f, gain: 0.08 }),
        );
        this.tone({ at: 0.3, dur: 0.6, wave: 'sine', freq: 1568, gain: 0.04, attack: 0.02 });
        break;
      case 'demolish':
        this.noiseBurst({ dur: 0.5, type: 'lowpass', freq: 900 * v, freqEnd: 200, gain: 0.45 });
        for (let i = 0; i < 4; i++)
          this.noiseBurst({
            at: 0.05 + i * 0.07,
            dur: 0.05,
            type: 'bandpass',
            freq: (1400 - i * 180) * v,
            q: 3,
            gain: 0.18,
          });
        break;
      case 'chestOpen':
        // Creaky hinge, then the lid thumps back.
        this.tone({
          dur: 0.28,
          wave: 'sawtooth',
          freq: 240 * v,
          freqEnd: 420,
          gain: 0.04,
          lowpass: 1400,
        });
        this.noiseBurst({ at: 0.26, dur: 0.1, type: 'lowpass', freq: 500, gain: 0.3 });
        break;
      case 'chestClose':
        this.noiseBurst({ dur: 0.12, type: 'lowpass', freq: 420 * v, gain: 0.45 });
        this.tone({ dur: 0.12, wave: 'sine', freq: 140, freqEnd: 90, gain: 0.25 });
        break;
      case 'close':
        this.tone({ dur: 0.08, wave: 'triangle', freq: 880, freqEnd: 600, gain: 0.06 });
        break;
    }
  }

  private envelope(gain: GainNode, t0: number, peak: number, attack: number, dur: number): void {
    const p = gain.gain;
    p.setValueAtTime(0.0001, t0);
    p.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + attack);
    p.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  private noiseBurst(o: NoiseOpts): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type;
    filter.frequency.setValueAtTime(o.freq, t0);
    if (o.freqEnd) filter.frequency.exponentialRampToValueAtTime(o.freqEnd, t0 + o.dur);
    filter.Q.value = o.q ?? 0.8;
    const gain = ctx.createGain();
    this.envelope(gain, t0, o.gain, o.attack ?? 0.003, o.dur);
    src.connect(filter).connect(gain).connect(this.master!);
    src.start(t0, Math.random() * 0.5, o.dur + 0.05);
  }

  private tone(o: ToneOpts): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (o.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.wave;
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, t0 + o.dur);
    const gain = ctx.createGain();
    this.envelope(gain, t0, o.gain, o.attack ?? 0.004, o.dur);
    let node: AudioNode = osc;
    if (o.lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lowpass;
      node = osc.connect(f);
    }
    node.connect(gain).connect(this.master!);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.05);
  }

  dispose(): void {
    window.removeEventListener('pointerdown', this.unlock, { capture: true });
    window.removeEventListener('keydown', this.unlock, { capture: true });
    document.removeEventListener('visibilitychange', this.onVisibility);
    void this.ctx?.close();
    this.ctx = null;
  }
}
