/**
 * Fixed-timestep simulation with variable-rate rendering. Gameplay advances in exact `fixedDt`
 * steps (stable physics/collision regardless of frame rate); rendering happens once per display
 * frame with an interpolation factor `alpha` between the last two simulation states.
 */
export class GameLoop {
  private raf = 0;
  private last = 0;
  private accumulator = 0;
  private _running = false;

  constructor(
    private readonly step: (dt: number) => void,
    private readonly render: (alpha: number, frameDt: number) => void,
    readonly fixedDt = 1 / 60,
    private readonly maxSteps = 5,
    private readonly scheduler: {
      request: (cb: (t: number) => void) => number;
      cancel: (id: number) => void;
    } = {
      request: (cb) => requestAnimationFrame(cb),
      cancel: (id) => cancelAnimationFrame(id),
    },
  ) {}

  get running(): boolean {
    return this._running;
  }

  start(): void {
    if (this._running) return;
    this._running = true;
    this.last = -1;
    this.accumulator = 0;
    this.raf = this.scheduler.request(this.frame);
  }

  stop(): void {
    this._running = false;
    this.scheduler.cancel(this.raf);
  }

  /** Advances one display frame at time `now` (ms). Exposed for tests. */
  tick(now: number): void {
    if (this.last < 0) this.last = now - this.fixedDt * 1000;
    // Clamp long frames (tab switches, hitches) so the simulation never spirals.
    const frameDt = Math.min((now - this.last) / 1000, 0.25);
    this.last = now;
    this.accumulator += frameDt;
    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < this.maxSteps) {
      this.step(this.fixedDt);
      this.accumulator -= this.fixedDt;
      steps++;
    }
    if (steps === this.maxSteps) this.accumulator = 0;
    this.render(this.accumulator / this.fixedDt, frameDt);
  }

  private readonly frame = (now: number): void => {
    if (!this._running) return;
    this.tick(now);
    if (this._running) this.raf = this.scheduler.request(this.frame);
  };
}
