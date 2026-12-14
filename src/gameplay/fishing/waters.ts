import { DEEP_WATER, type WaterBody } from '../../data/fish';
import { distanceToPolyline } from '../../core/math';
import {
  type FishingSpot,
  RIVER,
  RIVER_FISHING_SPOTS,
  WATER_LEVEL,
} from '../../world/layout/valley';
import { lakeEllipse } from '../../world/terrain/heightfield';

/**
 * Where fish can be caught: anywhere on the lake (from the shore or the dock), and on the river
 * only in front of its designated fishing spots. The glade pond has no fish (yet).
 */

/** Casts land at most this far from a spot's centre to count as fishing there. */
export const SPOT_RADIUS = 4.2;
/** Cast distances (m from the player). */
export const CAST_MIN = 2.2;
export const CAST_MAX = 8.5;
/** Water shallower than this is too shallow for a bobber. */
const MIN_DEPTH = 0.2;

export interface WaterHit {
  readonly body: WaterBody;
  readonly depth: number;
  readonly deep: boolean;
  /** The river fishing spot (river only). */
  readonly spot: FishingSpot | null;
}

export type Height = (x: number, z: number) => number;

/** What water is at (x, z), or null for land or water too shallow to fish. */
export function waterAt(x: number, z: number, height: Height): WaterHit | null {
  const depth = WATER_LEVEL - height(x, z);
  if (depth < MIN_DEPTH) return null;
  if (lakeEllipse(x, z) < 1.3)
    return { body: 'lake', depth, deep: depth >= DEEP_WATER, spot: null };
  if (distanceToPolyline(x, z, RIVER.points) < RIVER.halfWidth + 1.5) {
    let spot: FishingSpot | null = null;
    let best = SPOT_RADIUS;
    for (const s of RIVER_FISHING_SPOTS) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d <= best) {
        best = d;
        spot = s;
      }
    }
    return { body: 'river', depth, deep: false, spot };
  }
  return null;
}

/** Lake water anywhere, river water only at a fishing spot. */
export const isFishable = (w: WaterHit): boolean => w.body === 'lake' || w.spot !== null;

export interface CastTarget {
  readonly x: number;
  readonly z: number;
  readonly water: WaterHit;
}

export type CastSearch =
  | { readonly ok: true; readonly target: CastTarget }
  | { readonly ok: false; readonly reason: 'no-water' | 'not-a-spot' };

const ANGLES = [0, 0.18, -0.18, 0.36, -0.36];
const DISTANCES = [5.5, 4.5, 6.5, 3.6, 7.5, 2.8, 8.3];

/**
 * Finds where a cast from (x, z) facing `yaw` would land: straight ahead at a comfortable
 * distance if possible, otherwise a little to the side, nearer or farther.
 */
export function findCast(x: number, z: number, yaw: number, height: Height): CastSearch {
  let sawRiver = false;
  for (const da of ANGLES) {
    const sx = Math.sin(yaw + da);
    const sz = Math.cos(yaw + da);
    for (const d of DISTANCES) {
      const px = x + sx * d;
      const pz = z + sz * d;
      const w = waterAt(px, pz, height);
      if (w && isFishable(w)) return { ok: true, target: { x: px, z: pz, water: w } };
      if (w?.body === 'river') sawRiver = true;
    }
  }
  return { ok: false, reason: sawRiver ? 'not-a-spot' : 'no-water' };
}

/** A cast toward a tapped point on the water from where the player stands. */
export function castToward(
  x: number,
  z: number,
  tx: number,
  tz: number,
  height: Height,
): CastSearch {
  const d = Math.hypot(tx - x, tz - z);
  const w = waterAt(tx, tz, height);
  if (w && d >= CAST_MIN && d <= CAST_MAX && isFishable(w))
    return { ok: true, target: { x: tx, z: tz, water: w } };
  // Too far or too close: try along the same line.
  return findCast(x, z, Math.atan2(tx - x, tz - z), height);
}
