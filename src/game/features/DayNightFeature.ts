import { signal } from '@preact/signals';
import type { Scene, Vector3 } from 'three';
import {
  advanceClock,
  canSleep,
  type ClockState,
  deserializeClock,
  formatClock,
  isNightTime,
  partOfDay,
  serializeClock,
  sleepUntilDawn,
} from '../../gameplay/time/time.system';
import type { WorldMaterials } from '../../render/materials';
import type { QualityPreset } from '../../render/quality';
import type { SaveData } from '../../save/schema';
import { Fireflies } from '../../world/effects/Fireflies';
import { LanternLights, type LightSource } from '../../world/effects/LanternLights';
import { createSkyLighting, sampleSky, type SkyLighting } from '../../world/sky/dayCycle';
import type { Environment } from '../../world/sky/Environment';
import type { WaterHandle } from '../../world/water/Water';

export interface ClockView {
  readonly day: number;
  readonly time: string;
  readonly part: ReturnType<typeof partOfDay>;
  readonly night: boolean;
  /** 0..1 through the day (for the sun/moon dial). */
  readonly fraction: number;
  readonly canSleep: boolean;
}

export interface DayNightDeps {
  readonly scene: Scene;
  readonly env: Environment;
  readonly water: WaterHandle;
  readonly materials: WorldMaterials;
  readonly quality: QualityPreset;
  readonly save: SaveData | null;
  readonly staticLights: LightSource[];
}

/**
 * The day/night cycle: owns the clock, drives the sky, sun, moon, fog, water and lantern light
 * from it, and tells the game when a new day begins.
 */
export class DayNightFeature {
  readonly clock: ClockState;
  readonly view = signal<ClockView>({
    day: 1,
    time: '',
    part: 'morning',
    night: false,
    fraction: 0,
    canSleep: false,
  });
  readonly sky: SkyLighting = createSkyLighting();
  private readonly lights: LanternLights;
  private readonly fireflies: Fireflies;
  private revision = 0;
  private viewTimer = 0;

  constructor(private readonly d: DayNightDeps) {
    this.clock = deserializeClock(d.save?.clock);
    this.lights = new LanternLights(d.scene, d.quality.lanternLights);
    this.lights.setStatic(d.staticLights);
    this.fireflies = new Fireflies(1);
    d.scene.add(this.fireflies.points);
    this.apply();
    this.publish();
  }

  /** Advances the clock; returns how many new days began. */
  step(dt: number): number {
    const days = advanceClock(this.clock, dt);
    if (days > 0) this.revision++;
    return days;
  }

  get changeCount(): number {
    return this.revision;
  }

  get isNight(): boolean {
    return isNightTime(this.clock.minutes);
  }

  get lamps(): number {
    return this.sky.lamps;
  }

  /** Built lamps and lanterns changed. */
  setBuiltLights(sources: readonly LightSource[]): void {
    this.lights.setDynamic(sources);
  }

  setQuality(q: QualityPreset): void {
    this.lights.setCount(q.lanternLights);
  }

  /** Sleeps until morning; returns the seconds skipped, or null if it's too early for bed. */
  sleep(): number | null {
    if (!canSleep(this.clock.minutes)) return null;
    const skipped = sleepUntilDawn(this.clock);
    this.revision++;
    this.apply();
    this.publish();
    return skipped;
  }

  /** Per frame: lighting, lanterns and the HUD clock. */
  update(dt: number, focus: Vector3, time: number, pixelRatio: number): void {
    this.apply();
    this.lights.update(dt, focus, this.sky.lamps, time);
    this.fireflies.update(focus, focus.y, this.sky.stars, pixelRatio);
    this.viewTimer -= dt;
    if (this.viewTimer <= 0) {
      this.viewTimer = 0.5;
      this.publish();
    }
  }

  private apply(): void {
    const sky = sampleSky(this.sky, this.clock.minutes);
    this.d.env.setLighting(sky);
    // Water: sun glints by day, a cooler shimmer by night; it mirrors the horizon colour.
    this.d.water.setSun(sky.lightDir, sky.light);
    this.d.water.setSky(sky.horizon, Math.min(sky.lightIntensity / 2.7, 1) * 0.8 + 0.2);
    // Windows, lanterns and flames shine brighter as it gets dark.
    this.d.materials.glow.color.setScalar(0.9 + sky.lamps * 0.85);
  }

  private publish(): void {
    const m = this.clock.minutes;
    const v = this.view.value;
    const time = formatClock(m);
    const sleep = canSleep(m);
    if (v.time === time && v.day === this.clock.day && v.canSleep === sleep) return;
    this.view.value = {
      day: this.clock.day,
      time,
      part: partOfDay(m),
      night: isNightTime(m),
      fraction: m / 1440,
      canSleep: sleep,
    };
  }

  serialize(): Pick<SaveData, 'clock'> {
    return { clock: serializeClock(this.clock) };
  }

  dispose(): void {
    this.lights.dispose();
    this.d.scene.remove(this.fireflies.points);
    this.fireflies.dispose();
  }
}
