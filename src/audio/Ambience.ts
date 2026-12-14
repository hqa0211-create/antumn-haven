import type { AudioClient } from './AudioManager';

/** What the world around the player sounds like right now. */
export interface AmbienceParams {
  /** 0 = night .. 1 = full day (birds sing by day). */
  readonly daylight: number;
  /** 0..1: how close the river is. */
  readonly river: number;
  /** 0..1: how close the lake (or the glade pond) is. */
  readonly lake: number;
  /** 0..1: deep in the forest (more birds, softer wind). */
  readonly forest: number;
}

/**
 * The valley's soundscape, synthesised: wind in gusts, birdsong by day, crickets and the odd
 * owl at night, the river's babble and the lake lapping at the shore (louder as the player
 * gets close). Continuous layers are looped noise through filters; birds and crickets are
 * short synthesised calls, scheduled at random and panned around the listener.
 */
export class Ambience implements AudioClient {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private riverGain: GainNode | null = null;
  private lakeGain: GainNode | null = null;
  private lakeFilter: BiquadFilterNode | null = null;
  private params: AmbienceParams = { daylight: 1, river: 0, lake: 0, forest: 0 };
  private gust = 0.4;
  private gustTarget = 0.4;
  private birdTimer = 2;
  private cricketTimer = 1;
  private owlTimer = 25;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;

  start(ctx: AudioContext, out: GainNode, noise: AudioBuffer): void {
    this.ctx = ctx;
    this.out = out;
    const loop = (): AudioBufferSourceNode => {
      const s = ctx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      s.playbackRate.value = 0.9 + Math.random() * 0.2;
      s.start(ctx.currentTime, Math.random() * 1.5);
      this.sources.push(s);
      return s;
    };
    // Wind: band-passed noise whose pitch and level follow slow gusts.
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    loop().connect(this.windFilter).connect(this.windGain).connect(out);
    // River: brighter, bubbling noise.
    const riverFilter = ctx.createBiquadFilter();
    riverFilter.type = 'bandpass';
    riverFilter.frequency.value = 1400;
    riverFilter.Q.value = 0.5;
    this.riverGain = ctx.createGain();
    this.riverGain.gain.value = 0;
    loop().connect(riverFilter).connect(this.riverGain).connect(out);
    // Lake: low, slow swells against the shore.
    this.lakeFilter = ctx.createBiquadFilter();
    this.lakeFilter.type = 'lowpass';
    this.lakeFilter.frequency.value = 380;
    this.lakeGain = ctx.createGain();
    this.lakeGain.gain.value = 0;
    loop().connect(this.lakeFilter).connect(this.lakeGain).connect(out);
    this.last = ctx.currentTime;
    // Runs on its own timer, so the soundscape continues smoothly whatever the frame rate.
    this.timer = setInterval(() => this.tick(), 100);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.sources = [];
  }

  /** Called by the game a few times a second. */
  setParams(p: AmbienceParams): void {
    this.params = p;
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const dt = Math.min(now - this.last, 0.5);
    this.last = now;
    const p = this.params;

    // Gusts drift towards a new target every few seconds.
    if (Math.random() < dt * 0.25) this.gustTarget = 0.15 + Math.random() * 0.85;
    this.gust += (this.gustTarget - this.gust) * Math.min(dt * 0.6, 1);
    const shelter = 1 - p.forest * 0.45;
    this.windGain!.gain.setTargetAtTime((0.05 + this.gust * 0.09) * shelter, now, 0.4);
    this.windFilter!.frequency.setTargetAtTime(280 + this.gust * 520, now, 0.6);

    // Water: the river babbles (with a little flutter), the lake swells slowly.
    const flutter = 0.85 + Math.random() * 0.3;
    this.riverGain!.gain.setTargetAtTime(p.river * 0.16 * flutter, now, 0.15);
    const swell = 0.6 + 0.4 * Math.sin(now * 0.9) * Math.sin(now * 0.37 + 1);
    this.lakeGain!.gain.setTargetAtTime(p.lake * 0.22 * swell, now, 0.3);
    this.lakeFilter!.frequency.setTargetAtTime(300 + swell * 180, now, 0.3);

    // Birds by day: more of them in the woods.
    if (p.daylight > 0.2) {
      this.birdTimer -= dt * (0.6 + p.forest * 0.9) * p.daylight;
      if (this.birdTimer <= 0) {
        this.birdTimer = 1.5 + Math.random() * 5;
        this.bird(now + 0.05);
      }
    }
    // Crickets and the odd owl at night.
    const night = 1 - p.daylight;
    if (night > 0.3) {
      this.cricketTimer -= dt;
      if (this.cricketTimer <= 0) {
        this.cricketTimer = 0.5 + Math.random() * 0.6;
        this.cricket(now + 0.05, night);
      }
      this.owlTimer -= dt;
      if (this.owlTimer <= 0) {
        this.owlTimer = 25 + Math.random() * 40;
        this.owl(now + 0.05, night);
      }
    }
  }

  private voice(t: number, pan: number): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = 0;
    if (ctx.createStereoPanner) {
      const pn = ctx.createStereoPanner();
      pn.pan.value = pan;
      g.connect(pn).connect(this.out!);
    } else g.connect(this.out!);
    void t;
    return g;
  }

  private chirp(g: GainNode, t: number, f0: number, f1: number, dur: number, peak: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peak, t + dur * 0.2);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(env).connect(g);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** One of a few songbird calls, somewhere left or right. */
  private bird(t: number): void {
    const pan = Math.random() * 1.6 - 0.8;
    const g = this.voice(t, pan);
    const vol = 0.25 + Math.random() * 0.35;
    g.gain.value = vol;
    const base = 2400 + Math.random() * 1800;
    const kind = Math.floor(Math.random() * 4);
    if (kind === 0) {
      // "tsee-tsee": two quick rising whistles.
      for (let i = 0; i < 2; i++) this.chirp(g, t + i * 0.18, base, base * 1.35, 0.11, 0.12);
    } else if (kind === 1) {
      // A warble: notes hopping up and down.
      for (let i = 0; i < 6; i++) {
        const f = base * (i % 2 ? 1.18 : 0.94) * (1 + i * 0.03);
        this.chirp(g, t + i * 0.075, f, f * 1.05, 0.065, 0.09);
      }
    } else if (kind === 2) {
      // A falling trill.
      for (let i = 0; i < 9; i++) {
        const f = base * 1.4 * (1 - i * 0.045);
        this.chirp(g, t + i * 0.045, f * 1.04, f, 0.04, 0.07);
      }
    } else {
      // A two-note call, like a chickadee.
      this.chirp(g, t, base * 1.25, base * 1.22, 0.22, 0.1);
      this.chirp(g, t + 0.3, base * 1.02, base, 0.28, 0.09);
    }
  }

  /** A cricket's chirp: a few fast pulses of a high tone. */
  private cricket(t: number, night: number): void {
    const g = this.voice(t, Math.random() * 1.4 - 0.7);
    g.gain.value = 0.05 * night;
    const f = 4200 + Math.random() * 500;
    for (let i = 0; i < 3; i++) this.chirp(g, t + i * 0.045, f, f * 0.98, 0.03, 0.5);
  }

  private owl(t: number, night: number): void {
    const g = this.voice(t, Math.random() * 1.2 - 0.6);
    g.gain.value = 0.18 * night;
    this.chirp(g, t, 390, 360, 0.35, 0.5);
    this.chirp(g, t + 0.55, 400, 350, 0.6, 0.5);
  }
}
