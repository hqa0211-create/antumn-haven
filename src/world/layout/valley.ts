import type { Vec2 } from '../../core/math';

/**
 * The handcrafted AUTUMN HAVEN valley: 150 m × 150 m, centred on the origin.
 * Coordinates: +x = east, +z = south (north is −z). Units are metres.
 *
 * Everything that shapes the world — terrain brushes, paths, buildings, vegetation zones —
 * reads from this file, so the layout can be tuned (or a second region added) as data.
 */

export const WORLD_SEED = 1029;
export const WORLD_SIZE = 150;
export const WORLD_HALF = WORLD_SIZE / 2;
/** Terrain vertex spacing (m). Low-poly faceted look + cheap. */
export const TERRAIN_RES = 1.5;
export const WATER_LEVEL = 0;
/** Players can walk up to this distance from the centre on each axis. */
export const PLAYABLE_HALF = 70;
/** Terrain higher than this is the valley's surrounding hills (not walkable). */
export const MAX_WALK_HEIGHT = 6.5;
/** Minimum terrain height above the water surface that counts as dry land. */
export const SHORE_MARGIN = 0.12;

export interface RectArea {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

export interface CircleArea {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface PathDef {
  readonly id: string;
  readonly points: readonly Vec2[];
  readonly width: number;
  /** `trail` paths are narrow and faint (e.g. the hidden glade trail). */
  readonly style: 'road' | 'trail';
}

export interface DeckDef {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** Length along the deck's local z axis. */
  readonly length: number;
  readonly width: number;
  readonly rotY: number;
  /** Walking surface height. */
  readonly height: number;
}

export interface HouseDef {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  /** Door faces local +z, rotated by rotY. */
  readonly rotY: number;
  readonly variant: number;
}

export const SPAWN: Vec2 = { x: 6, z: 5.5 };

export const COTTAGE: HouseDef = {
  id: 'cottage',
  x: 6,
  z: -2,
  width: 7,
  depth: 6,
  rotY: 0,
  variant: 0,
};

/** The player's farm fields (fenced, east of the cottage). */
export const FARM: RectArea = { x: 23, z: 2, width: 16, depth: 13 };
/** Gap in the west fence of the farm, facing the cottage. */
export const FARM_GATE = { z: 2, width: 3 };
export const PUMPKIN_PATCH: CircleArea = { x: -2, z: 11, radius: 3.6 };

export const LAKE = { x: 32, z: 44, rx: 22, rz: 16 } as const;

export const RIVER = {
  halfWidth: 2.4,
  points: [
    { x: -20, z: -82 },
    { x: -16, z: -56 },
    { x: -22, z: -38 },
    { x: -14, z: -20 },
    { x: -10, z: -2 },
    { x: -6, z: 16 },
    { x: 4, z: 28 },
    { x: 16, z: 38 },
  ] as const satisfies readonly Vec2[],
} as const;

/**
 * Designated river fishing spots: a little plank landing on the east bank, with fish ripples in
 * the water in front of it. `x, z` is the water (the middle of the river); `bankX, bankZ` is where
 * to stand; `facing` is the yaw from the bank toward the water.
 */
export interface FishingSpot {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly bankX: number;
  readonly bankZ: number;
  readonly facing: number;
}

function riverSpot(id: string, segment: number, t: number): FishingSpot {
  const a = RIVER.points[segment]!;
  const b = RIVER.points[segment + 1]!;
  const x = a.x + (b.x - a.x) * t;
  const z = a.z + (b.z - a.z) * t;
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  // Normal pointing east (toward the middle of the valley).
  let nx = (b.z - a.z) / len;
  let nz = -(b.x - a.x) / len;
  if (nx < 0) {
    nx = -nx;
    nz = -nz;
  }
  const d = RIVER.halfWidth + 1.5;
  return { id, x, z, bankX: x + nx * d, bankZ: z + nz * d, facing: Math.atan2(-nx, -nz) };
}

export const RIVER_FISHING_SPOTS: readonly FishingSpot[] = [
  riverSpot('north-bend', 2, 0.5),
  riverSpot('bridge-pool', 3, 0.42),
  riverSpot('lake-run', 5, 0.5),
];

export const BRIDGE: DeckDef = {
  id: 'bridge',
  x: -10,
  z: -2,
  length: 11,
  width: 2.8,
  // Deck runs east–west across the river (local z → world x).
  rotY: Math.PI / 2,
  height: 1.3,
};

export const DOCK: DeckDef = {
  id: 'dock',
  x: 24,
  z: 32.5,
  length: 11,
  width: 2.3,
  rotY: 0,
  height: 0.72,
};

export const VILLAGE: CircleArea = { x: -46, z: 4, radius: 12 };
export const WELL: Vec2 = { x: -46, z: 4 };

const facing = (hx: number, hz: number, tx: number, tz: number): number =>
  Math.atan2(tx - hx, tz - hz);

export const VILLAGE_HOUSES: readonly HouseDef[] = [
  { id: 'house-a', x: -54, z: -6, width: 5.5, depth: 5, variant: 1, rotY: facing(-54, -6, -46, 4) },
  { id: 'house-b', x: -37, z: -7, width: 5, depth: 4.6, variant: 2, rotY: facing(-37, -7, -46, 4) },
  {
    id: 'house-c',
    x: -57,
    z: 11,
    width: 5.2,
    depth: 4.8,
    variant: 3,
    rotY: facing(-57, 11, -46, 4),
  },
];

/** Secret clearing in the north-east forest, reached by a faint trail. */
export const HIDDEN_GLADE: CircleArea = { x: 46, z: -48, radius: 8.5 };
export const GLADE_POND: CircleArea = { x: 48, z: -50, radius: 3.2 };
/** Two big boulders that frame the hidden trail's entrance. */
export const GLADE_GATE_ROCKS: readonly Vec2[] = [
  { x: 33.5, z: -44.4 },
  { x: 33.5, z: -49.4 },
];

export const PATHS: readonly PathDef[] = [
  {
    id: 'cottage-dock',
    width: 2.6,
    style: 'road',
    points: [
      { x: 6, z: 2 },
      { x: 8.5, z: 8 },
      { x: 14, z: 15 },
      { x: 20, z: 21 },
      { x: 24, z: 27.5 },
    ],
  },
  {
    id: 'cottage-village',
    width: 2.6,
    style: 'road',
    points: [
      { x: 4, z: 2 },
      { x: -3, z: -1 },
      { x: -16, z: -2 },
      { x: -26, z: 0 },
      { x: -36, z: 3 },
    ],
  },
  {
    id: 'cottage-farm',
    width: 2.2,
    style: 'road',
    points: [
      { x: 8, z: 2 },
      { x: 15.5, z: 2 },
    ],
  },
  {
    id: 'forest-road',
    width: 2.4,
    style: 'road',
    points: [
      { x: 5, z: -5 },
      { x: 3, z: -16 },
      { x: 6, z: -28 },
      { x: 12, z: -40 },
      { x: 10, z: -55 },
      { x: 4, z: -64 },
    ],
  },
  {
    id: 'pasture-trail',
    width: 1.4,
    style: 'trail',
    points: [
      { x: 14.4, z: 1.4 },
      { x: 14.4, z: -5.4 },
      { x: 23, z: -6.1 },
      { x: 32.4, z: -5.2 },
      { x: 32.6, z: 3.5 },
      { x: 35, z: 3.5 },
    ],
  },
  {
    id: 'hidden-trail',
    width: 1.5,
    style: 'trail',
    points: [
      { x: 11.5, z: -43 },
      { x: 20, z: -47.5 },
      { x: 28, z: -46 },
      { x: 34, z: -47 },
      { x: 39, z: -47.6 },
    ],
  },
];

/** Small cosy scenery near the cottage and along paths. */
export const LANTERNS: readonly Vec2[] = [
  { x: 2.6, z: 1.5 },
  { x: -18, z: -0.4 },
  { x: -34, z: 4.8 },
  { x: 18, z: 18.8 },
  { x: 22.4, z: 26.4 },
  { x: -40, z: -0.5 },
  { x: -50, z: 9 },
];

export const SIGNPOST: Vec2 = { x: 1, z: 3.6 };
export const SCARECROW: Vec2 = { x: 27, z: -0.5 };
/** Rain barrel just outside the farm gate: refills the watering can. */
export const RAIN_BARREL: Vec2 = { x: 13.7, z: 5.2 };
export const ROWBOAT = { x: 20.6, z: 35.5, rotY: 0.35 } as const;

export const HAY_BALES: readonly (Vec2 & { rot: number })[] = [
  { x: 12.4, z: -4.5, rot: 0.3 },
  { x: 13.6, z: -2.6, rot: 1.2 },
  { x: 31.8, z: -7.6, rot: 0.1 },
];

/**
 * Designated building plots: open meadows by the farm where the player may build. Trees, rocks,
 * bushes and branches never grow inside them (see `world/scatter.ts`), so they stay buildable.
 * Axis-aligned rectangles; `x0..x1` × `z0..z1`.
 */
export interface BuildZone {
  readonly id: string;
  readonly name: string;
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

export const BUILD_ZONES: readonly BuildZone[] = [
  { id: 'north-yard', name: 'North Yard', x0: 9, x1: 30.5, z0: -16, z1: -7 },
  { id: 'lakeside-meadow', name: 'Lakeside Meadow', x0: 22, x1: 37, z0: 11, z1: 21 },
  { id: 'cottage-garden', name: 'Cottage Garden', x0: -6, x1: 1.5, z0: -13, z1: -6.2 },
];

/** The building plot containing (x, z) (grown by `margin`), if any. */
export function buildZoneAt(x: number, z: number, margin = 0): BuildZone | null {
  for (const b of BUILD_ZONES)
    if (x >= b.x0 - margin && x <= b.x1 + margin && z >= b.z0 - margin && z <= b.z1 + margin)
      return b;
  return null;
}

/** Where a plot's sign stands: just outside the corner nearest the cottage, facing out. */
export function plotSign(zone: BuildZone): { x: number; z: number; rotY: number } {
  const cx = (zone.x0 + zone.x1) / 2;
  const cz = (zone.z0 + zone.z1) / 2;
  const x = Math.abs(zone.x0 - COTTAGE.x) < Math.abs(zone.x1 - COTTAGE.x) ? zone.x0 : zone.x1;
  const z = Math.abs(zone.z0 - COTTAGE.z) < Math.abs(zone.z1 - COTTAGE.z) ? zone.z0 : zone.z1;
  const sx = x + Math.sign(x - cx) * 0.9;
  const sz = z + Math.sign(z - cz) * 0.9;
  return { x: sx, z: sz, rotY: Math.atan2(sx - cx, sz - cz) };
}

/**
 * The animal pasture east of the farm: a fenced meadow where the cows, sheep and chickens live,
 * with a gate in the west fence facing the farm. Axis-aligned, `x0..x1` × `z0..z1`.
 */
export const PASTURE = { x0: 34, x1: 45.5, z0: -2.5, z1: 9.5, gateZ: 3.5, gateWidth: 2.6 } as const;
/** The chicken coop that comes with the farm (in the pasture's north-east corner, door west). */
export const STARTER_COOP = { x: 43.4, z: -0.2, rotY: -Math.PI / 2 } as const;
export const WATER_TROUGH = { x: 37.2, z: 8.2, rotY: 0 } as const;
export const HAY_FEEDER = { x: 41.6, z: 8.3, rotY: 0 } as const;

/** Where the ducks swim (a calm stretch of the lake) and where they lay their eggs. */
export const DUCK_POND = { x: 37, z: 40, radius: 7.5 } as const;
export const DUCK_NEST = { x: 41.6, z: 28.6 } as const;

/**
 * The village market stall: buy seeds and supplies, sell the farm's produce. Faces the path
 * coming in from the farm.
 */
export const MARKET = { x: -38.6, z: 11.2, rotY: Math.atan2(-30 - -38.6, 4 - 11.2) } as const;
/** Where the player stands to trade: in front of the counter. */
export function marketFront(): { x: number; z: number } {
  return { x: MARKET.x + Math.sin(MARKET.rotY) * 2.3, z: MARKET.z + Math.cos(MARKET.rotY) * 2.3 };
}

/** Areas the world scatter keeps free of trees, rocks and bushes. */
export function isReserved(x: number, z: number, margin = 0): boolean {
  if (buildZoneAt(x, z, margin)) return true;
  const m = margin + 1;
  if (x >= PASTURE.x0 - m && x <= PASTURE.x1 + m && z >= PASTURE.z0 - m && z <= PASTURE.z1 + m)
    return true;
  if (Math.hypot(x - MARKET.x, z - MARKET.z) < 4.5 + margin) return true;
  return Math.hypot(x - DUCK_NEST.x, z - DUCK_NEST.z) < 2 + margin;
}

/** Rectangles kept clear of trees and rocks (buildings, yards, the farm). */
export const CLEARINGS: readonly CircleArea[] = [
  ...RIVER_FISHING_SPOTS.map((s) => ({ x: s.bankX, z: s.bankZ, radius: 2.6 })),
  { x: COTTAGE.x, z: COTTAGE.z, radius: 9.5 },
  { x: VILLAGE.x, z: VILLAGE.z, radius: VILLAGE.radius + 3 },
  { x: PUMPKIN_PATCH.x, z: PUMPKIN_PATCH.z, radius: PUMPKIN_PATCH.radius + 1.5 },
  { x: HIDDEN_GLADE.x, z: HIDDEN_GLADE.z, radius: HIDDEN_GLADE.radius - 0.5 },
  { x: -10, z: -2, radius: 7 },
  { x: 24, z: 27, radius: 4 },
];
