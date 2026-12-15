import { clamp, distanceToPolyline, smoothstep } from '../../core/math';
import { fbm } from '../../core/noise';
import { CLEARINGS, FARM, PATHS, WORLD_SEED } from '../layout/valley';

/**
 * Surface classification shared by terrain colouring and vegetation placement, so trees never
 * grow on paths and grass never grows in the farm fields.
 */

/** 0..1 how "forest" a location is (tree density, leaf-litter ground colour). */
export function forestDensity(x: number, z: number): number {
  const n = fbm(x * 0.05, z * 0.05, WORLD_SEED + 11, 3);
  // Main autumn forest across the north of the valley.
  let d = smoothstep(-16, -30, z + n * 8);
  // Western woods north of the village.
  d = Math.max(d, smoothstep(-42, -58, x + n * 6) * smoothstep(-6, -18, z));
  // Groves: east of the farm, and south-west meadow.
  d = Math.max(d, 1 - smoothstep(6, 14, Math.hypot(x - 46, z + 14) + n * 3));
  d = Math.max(d, 1 - smoothstep(5, 12, Math.hypot(x + 34, z - 34) + n * 3));
  // Dense ring along the valley rim.
  const edge = Math.max(Math.abs(x), Math.abs(z));
  d = Math.max(d, smoothstep(55, 65, edge + n * 4));
  return clamp(d, 0, 1);
}

export interface PathInfluence {
  /** 0..1 on a road (1 = centre). */
  road: number;
  /** 0..1 on a faint trail. */
  trail: number;
  /** Distance to the nearest path edge (negative = on the path). */
  edgeDistance: number;
}

const scratch: PathInfluence = { road: 0, trail: 0, edgeDistance: 0 };

/** Path coverage at a point. Returns a shared scratch object. */
export function pathInfluence(x: number, z: number): PathInfluence {
  let road = 0;
  let trail = 0;
  let edge = Infinity;
  const wobble = fbm(x * 0.4, z * 0.4, WORLD_SEED + 5, 2) * 0.35;
  for (const p of PATHS) {
    const d = distanceToPolyline(x, z, p.points) + wobble;
    const half = p.width / 2;
    edge = Math.min(edge, d - half);
    const v = 1 - smoothstep(half - 0.5, half + 0.35, d);
    if (p.style === 'road') road = Math.max(road, v);
    else trail = Math.max(trail, v);
  }
  scratch.road = road;
  scratch.trail = trail;
  scratch.edgeDistance = edge;
  return scratch;
}

export const inFarm = (x: number, z: number, margin = 0): boolean =>
  Math.abs(x - FARM.x) <= FARM.width / 2 + margin &&
  Math.abs(z - FARM.z) <= FARM.depth / 2 + margin;

/** True if no trees / rocks should be placed here (buildings, yards, farm). */
export function inClearing(x: number, z: number, margin = 0): boolean {
  if (inFarm(x, z, 2 + margin)) return true;
  for (const c of CLEARINGS) {
    if (Math.hypot(x - c.x, z - c.z) < c.radius + margin) return true;
  }
  return false;
}
