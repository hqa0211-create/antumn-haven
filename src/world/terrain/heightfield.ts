import { distanceToPolyline, lerp, smoothstep } from '../../core/math';
import { fbm } from '../../core/noise';
import {
  BRIDGE,
  COTTAGE,
  DOCK,
  FARM,
  GLADE_POND,
  HIDDEN_GLADE,
  LAKE,
  RIVER,
  TERRAIN_RES,
  VILLAGE,
  WORLD_HALF,
  WORLD_SEED,
  WORLD_SIZE,
} from '../layout/valley';

function flattenCircle(
  h: number,
  x: number,
  z: number,
  cx: number,
  cz: number,
  radius: number,
  target: number,
  blend: number,
): number {
  const d = Math.hypot(x - cx, z - cz);
  return lerp(h, target, 1 - smoothstep(radius, radius + blend, d));
}

function flattenRect(
  h: number,
  x: number,
  z: number,
  cx: number,
  cz: number,
  hw: number,
  hd: number,
  target: number,
  blend: number,
): number {
  const dx = Math.max(Math.abs(x - cx) - hw, 0);
  const dz = Math.max(Math.abs(z - cz) - hd, 0);
  return lerp(h, target, 1 - smoothstep(0, blend, Math.hypot(dx, dz)));
}

/** Normalised elliptical distance from the lake centre (1 ≈ outer rim of the bowl). */
export const lakeEllipse = (x: number, z: number): number =>
  Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);

/** Ends of a deck (bridge/dock) along its length axis, in world space. */
export function deckEnds(
  deck: typeof BRIDGE,
): [{ x: number; z: number }, { x: number; z: number }] {
  const dx = Math.sin(deck.rotY) * (deck.length / 2);
  const dz = Math.cos(deck.rotY) * (deck.length / 2);
  return [
    { x: deck.x - dx, z: deck.z - dz },
    { x: deck.x + dx, z: deck.z + dz },
  ];
}

/**
 * Analytic terrain height (metres) for any point in the valley. The water surface is at y = 0;
 * the lake and river are carved below it, the rim of the valley rises into hills.
 */
export function computeTerrainHeight(x: number, z: number): number {
  const n = fbm(x * 0.028, z * 0.028, WORLD_SEED, 4);
  let h = 1.15 + n * 0.7 + fbm(x * 0.12, z * 0.12, WORLD_SEED + 7, 2) * 0.12;

  // Rolling hills around the valley rim.
  const edge = Math.max(Math.abs(x), Math.abs(z));
  const rim = smoothstep(57, 74, edge + n * 3);
  h += rim * (9 + fbm(x * 0.06, z * 0.06, WORLD_SEED + 3, 3) * 4);

  // Level ground for the farm, buildings and the glade.
  h = flattenRect(h, x, z, FARM.x, FARM.z, FARM.width / 2 + 2, FARM.depth / 2 + 2, 1.2, 5);
  h = flattenCircle(h, x, z, COTTAGE.x, COTTAGE.z, 7.5, 1.25, 5);
  h = flattenCircle(h, x, z, VILLAGE.x, VILLAGE.z, VILLAGE.radius + 1, 1.05, 6);
  h = flattenCircle(h, x, z, HIDDEN_GLADE.x, HIDDEN_GLADE.z, HIDDEN_GLADE.radius, 1.7, 5);

  // Bridge abutments and the dock's landing sit just below their deck height.
  for (const end of deckEnds(BRIDGE)) {
    h = flattenCircle(h, x, z, end.x, end.z, 1.8, BRIDGE.height - 0.15, 2.5);
  }
  const [dockLand] = deckEnds(DOCK);
  h = flattenCircle(h, x, z, dockLand.x, dockLand.z - 0.5, 2, DOCK.height - 0.05, 2.5);

  // River channel.
  const dr = distanceToPolyline(x, z, RIVER.points);
  const hw = RIVER.halfWidth;
  if (dr < hw + 4) {
    const bed = -0.8 + (dr / hw) ** 2 * 0.85;
    h = lerp(h, bed, 1 - smoothstep(hw * 0.85, hw + 3, dr));
  }

  // Hidden glade pond.
  const dp = Math.hypot(x - GLADE_POND.x, z - GLADE_POND.z);
  if (dp < GLADE_POND.radius + 2) {
    const bed = -0.6 + (dp / GLADE_POND.radius) ** 2 * 0.75;
    h = lerp(h, bed, 1 - smoothstep(GLADE_POND.radius * 0.8, GLADE_POND.radius + 1.6, dp));
  }

  // Fishing lake bowl (applied last so it wins over the rim hills).
  const e = lakeEllipse(x, z);
  if (e < 1.35) {
    const bed = -2.1 + 2.4 * e * e;
    h = lerp(h, bed, 1 - smoothstep(0.95, 1.3, e));
  }

  return h;
}

/**
 * Terrain heights sampled on a regular grid. `sample()` interpolates on the same triangles the
 * terrain mesh uses, so the player's feet sit exactly on the rendered ground.
 */
export class Heightfield {
  /** Vertices per side. */
  readonly n: number;
  readonly res: number;
  readonly heights: Float32Array;

  constructor(
    heightFn: (x: number, z: number) => number = computeTerrainHeight,
    res = TERRAIN_RES,
  ) {
    this.res = res;
    this.n = Math.round(WORLD_SIZE / res) + 1;
    this.heights = new Float32Array(this.n * this.n);
    for (let j = 0; j < this.n; j++) {
      for (let i = 0; i < this.n; i++) {
        this.heights[j * this.n + i] = heightFn(-WORLD_HALF + i * res, -WORLD_HALF + j * res);
      }
    }
  }

  /** Height of grid vertex (i, j), clamped to the grid. */
  at(i: number, j: number): number {
    const n = this.n;
    const ci = i < 0 ? 0 : i >= n ? n - 1 : i;
    const cj = j < 0 ? 0 : j >= n ? n - 1 : j;
    return this.heights[cj * n + ci]!;
  }

  /**
   * Height at a world position. Each grid cell is split along its anti-diagonal into
   * triangles (a, c, b) and (b, c, d), matching TerrainMesh.
   */
  sample(x: number, z: number): number {
    const gx = (x + WORLD_HALF) / this.res;
    const gz = (z + WORLD_HALF) / this.res;
    let i = Math.floor(gx);
    let j = Math.floor(gz);
    i = i < 0 ? 0 : i > this.n - 2 ? this.n - 2 : i;
    j = j < 0 ? 0 : j > this.n - 2 ? this.n - 2 : j;
    const fx = Math.min(Math.max(gx - i, 0), 1);
    const fz = Math.min(Math.max(gz - j, 0), 1);
    const a = this.at(i, j);
    const b = this.at(i + 1, j);
    const c = this.at(i, j + 1);
    const d = this.at(i + 1, j + 1);
    if (fx + fz <= 1) return a + (b - a) * fx + (c - a) * fz;
    return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
}
