import { Color, PointLight, type Scene, type Vector3 } from 'three';

/** Something that glows at night: a lantern, a lit window, a lamp post. */
export interface LightSource {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Relative brightness (1 = a lantern). */
  readonly strength: number;
  /** Reach in metres. */
  readonly range: number;
}

const WARM = new Color(0xffb35c);

/**
 * Real light from lanterns at night. A small, fixed pool of point lights (the count depends on
 * the quality preset) is moved to the light sources nearest the player, so any number of
 * lanterns can glow while the shaders only ever handle a few lights. The pool size never changes
 * with the time of day (that would recompile every shader at dusk); by day the lights are just
 * at zero intensity.
 */
export class LanternLights {
  private lights: PointLight[] = [];
  private statics: LightSource[] = [];
  private dynamics: readonly LightSource[] = [];
  private chosen: (LightSource | null)[] = [];
  private timer = 0;
  private readonly scored: { s: LightSource; d: number }[] = [];

  constructor(
    private readonly scene: Scene,
    count: number,
  ) {
    this.setCount(count);
  }

  setCount(count: number): void {
    if (count === this.lights.length) return;
    for (const l of this.lights) {
      this.scene.remove(l);
      l.dispose();
    }
    this.lights = Array.from({ length: count }, () => {
      const l = new PointLight(WARM, 0, 9, 1.6);
      l.castShadow = false;
      this.scene.add(l);
      return l;
    });
    this.chosen = this.lights.map(() => null);
    this.timer = 0;
  }

  get count(): number {
    return this.lights.length;
  }

  setStatic(sources: LightSource[]): void {
    this.statics = sources;
    this.timer = 0;
  }

  /** Light sources that change (built lamps); call again whenever they do. */
  setDynamic(sources: readonly LightSource[]): void {
    this.dynamics = sources;
    this.timer = 0;
  }

  /**
   * @param lamps 0 (day) .. 1 (night)
   * @param time seconds, for a gentle flicker
   */
  update(dt: number, focus: Vector3, lamps: number, time: number): void {
    if (this.lights.length === 0) return;
    this.timer -= dt;
    if (this.timer <= 0 && lamps > 0) {
      this.timer = 0.3;
      this.pick(focus);
    }
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i]!;
      const s = this.chosen[i];
      if (!s || lamps <= 0) {
        l.intensity = 0;
        continue;
      }
      const flicker =
        0.92 + 0.05 * Math.sin(time * 7.3 + i * 1.7) + 0.03 * Math.sin(time * 17.1 + i);
      // Fade lights out towards the edge of the chosen set's reach (no popping as they move).
      const d = Math.hypot(s.x - focus.x, s.z - focus.z);
      const fade = 1 - Math.min(Math.max((d - 26) / 10, 0), 1);
      l.intensity = 4.2 * s.strength * lamps * flicker * fade;
      l.distance = s.range;
    }
  }

  private pick(focus: Vector3): void {
    const scored = this.scored;
    scored.length = 0;
    const consider = (s: LightSource) => {
      const d = Math.hypot(s.x - focus.x, s.z - focus.z);
      if (d < 36) scored.push({ s, d });
    };
    for (const s of this.statics) consider(s);
    for (const s of this.dynamics) consider(s);
    scored.sort((a, b) => a.d - b.d);
    for (let i = 0; i < this.lights.length; i++) {
      const s = scored[i]?.s ?? null;
      this.chosen[i] = s;
      if (s) this.lights[i]!.position.set(s.x, s.y, s.z);
    }
  }

  dispose(): void {
    for (const l of this.lights) {
      this.scene.remove(l);
      l.dispose();
    }
    this.lights = [];
  }
}
