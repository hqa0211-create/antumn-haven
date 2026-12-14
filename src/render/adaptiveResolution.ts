/**
 * Adjusts the render pixel ratio to keep the frame rate smooth. Fill rate is the main GPU cost on
 * Retina iPads and phones, so resolution is the most effective lever.
 *
 * - Frame time above `slowMs` (default ≈ 48 FPS) for 2 s → lower resolution one step.
 * - Frame time at `fastMs` (≈ 58+ FPS) for 6 s → raise one step, but never back to a level that
 *   was just too slow (ceiling) until `cooldownS` has passed.
 * The 30 FPS minimum is protected because the step down happens well before that.
 */
export interface AdaptiveResolutionOptions {
  readonly step?: number;
  readonly slowMs?: number;
  readonly fastMs?: number;
  readonly cooldownS?: number;
}

export class AdaptiveResolution {
  value: number;
  private ema = 16.7;
  private evalTimer = 0;
  private slowEvals = 0;
  private fastEvals = 0;
  private ceiling: number;
  private ceilingTimer = 0;
  private readonly step: number;
  private readonly slowMs: number;
  private readonly fastMs: number;
  private readonly cooldownS: number;

  constructor(
    private min: number,
    private max: number,
    initial: number,
    opts: AdaptiveResolutionOptions = {},
  ) {
    this.value = clamp(initial, min, max);
    this.ceiling = max;
    this.step = opts.step ?? 0.1;
    this.slowMs = opts.slowMs ?? 1000 / 48;
    this.fastMs = opts.fastMs ?? 1000 / 57;
    this.cooldownS = opts.cooldownS ?? 30;
  }

  /** Change the allowed range (e.g. after a quality preset change). */
  configure(min: number, max: number, value: number): void {
    this.min = min;
    this.max = max;
    this.ceiling = max;
    this.value = clamp(value, min, max);
    this.slowEvals = 0;
    this.fastEvals = 0;
  }

  /** Already at the lowest resolution allowed. */
  get atMin(): boolean {
    return this.value <= this.min + 1e-6;
  }

  get averageFrameMs(): number {
    return this.ema;
  }

  /**
   * Feed one frame's duration. Returns true if `value` changed. Frames longer than 250 ms
   * (tab switches, hitches) are ignored.
   */
  update(frameMs: number): boolean {
    if (frameMs <= 0 || frameMs > 250) return false;
    const dt = frameMs / 1000;
    this.ema += (frameMs - this.ema) * 0.08;

    if (this.ceiling < this.max) {
      this.ceilingTimer += dt;
      if (this.ceilingTimer > this.cooldownS) {
        this.ceiling = this.max;
        this.ceilingTimer = 0;
      }
    }

    this.evalTimer += dt;
    if (this.evalTimer < 1) return false;
    this.evalTimer = 0;

    if (this.ema > this.slowMs) {
      this.fastEvals = 0;
      if (++this.slowEvals >= 2 && this.value > this.min) {
        this.ceiling = this.value - this.step * 0.5;
        this.ceilingTimer = 0;
        return this.set(this.value - this.step);
      }
    } else if (this.ema < this.fastMs) {
      this.slowEvals = 0;
      if (++this.fastEvals >= 6 && this.value + this.step <= this.ceiling + 1e-6) {
        this.fastEvals = 0;
        return this.set(this.value + this.step);
      }
    } else {
      this.slowEvals = 0;
      this.fastEvals = 0;
    }
    return false;
  }

  private set(v: number): boolean {
    const next = Math.round(clamp(v, this.min, this.max) * 100) / 100;
    this.slowEvals = 0;
    if (next === this.value) return false;
    this.value = next;
    return true;
  }
}

const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), b);
