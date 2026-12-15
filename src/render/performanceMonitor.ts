/**
 * Watches the frame rate over time. Adaptive resolution handles small dips; when it has nothing
 * left to give (already at its lowest resolution) and the game still runs below the 30 FPS
 * floor, the monitor asks for a lighter graphics preset (only on the Auto setting).
 *
 * Also keeps the numbers the debug overlay shows: average FPS and the slowest recent frame.
 */
export interface PerformanceMonitorOptions {
  /** Below this FPS (sustained) a step down is requested. */
  readonly floorFps?: number;
  /** Seconds the slowness must last. */
  readonly sustainS?: number;
  /** Seconds to wait after a change before judging again. */
  readonly settleS?: number;
}

export class PerformanceMonitor {
  private ema = 16.7;
  private slowFor = 0;
  private settle: number;
  private worst = 0;
  private worstWindow = 0;
  private worstShown = 0;
  private readonly floorMs: number;
  private readonly sustainS: number;
  private readonly settleS: number;

  constructor(opts: PerformanceMonitorOptions = {}) {
    this.floorMs = 1000 / (opts.floorFps ?? 30);
    this.sustainS = opts.sustainS ?? 4;
    this.settleS = opts.settleS ?? 6;
    // Shaders compile and textures upload in the first seconds: don't judge those.
    this.settle = this.settleS;
  }

  get averageFps(): number {
    return Math.round(1000 / this.ema);
  }

  /** The slowest frame (ms) in the last two to four seconds. */
  get worstFrameMs(): number {
    return Math.round(Math.max(this.worstShown, this.worst));
  }

  /**
   * Feeds one frame. `canGoLower` says whether a lighter preset exists, `resolutionAtMin`
   * whether adaptive resolution is already at its floor. Returns true when a step down is due.
   */
  update(frameMs: number, resolutionAtMin: boolean, canGoLower: boolean): boolean {
    if (frameMs <= 0 || frameMs > 250) return false;
    const dt = frameMs / 1000;
    this.ema += (frameMs - this.ema) * 0.05;
    this.worst = Math.max(this.worst, frameMs);
    this.worstWindow += dt;
    if (this.worstWindow > 2) {
      this.worstShown = this.worst;
      this.worst = 0;
      this.worstWindow = 0;
    }
    if (this.settle > 0) {
      this.settle -= dt;
      return false;
    }
    if (this.ema > this.floorMs && resolutionAtMin && canGoLower) {
      this.slowFor += dt;
      if (this.slowFor >= this.sustainS) {
        this.slowFor = 0;
        this.settle = this.settleS;
        return true;
      }
    } else this.slowFor = Math.max(0, this.slowFor - dt * 0.5);
    return false;
  }

  /** After a quality change or a pause: start judging afresh. */
  reset(): void {
    this.slowFor = 0;
    this.settle = this.settleS;
    this.ema = 16.7;
  }
}
