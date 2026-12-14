import { createRng, type Rng } from '../core/rng';
import { samplePolyline, polylineLength } from '../core/math';
import { fbm } from '../core/noise';
import {
  buildZoneAt,
  COTTAGE,
  GLADE_GATE_ROCKS,
  GLADE_POND,
  HIDDEN_GLADE,
  type HouseDef,
  MAX_WALK_HEIGHT,
  PUMPKIN_PATCH,
  RIVER,
  VILLAGE_HOUSES,
  WELL,
  WORLD_HALF,
  WORLD_SEED,
} from './layout/valley';
import { type Heightfield, lakeEllipse } from './terrain/heightfield';
import { forestDensity, inClearing, inFarm, pathInfluence } from './terrain/surface';

/**
 * Deterministic placement of everything that grows or lies around in the valley. Pure data
 * (no Three.js), so it is unit-tested and also feeds the collision world.
 */

export type TreeSpecies = 'maple' | 'oak' | 'birch' | 'pine';
export const TREE_SPECIES: readonly TreeSpecies[] = ['maple', 'oak', 'birch', 'pine'];

export interface Instance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly rotY: number;
  /** Variant index (colour or shape variant). */
  readonly variant: number;
  /** 0..1 random rank, used to thin out instances on lower quality presets. */
  readonly rank: number;
}

export interface TreeInstance extends Instance {
  readonly species: TreeSpecies;
}

export interface ValleyScatter {
  readonly trees: TreeInstance[];
  readonly rocks: Instance[];
  readonly bushes: Instance[];
  readonly grass: Instance[];
  readonly flowers: Instance[];
  readonly mushrooms: Instance[];
  readonly glowMushrooms: Instance[];
  readonly pumpkins: Instance[];
  readonly standingStones: Instance[];
  /** Fallen branches on the forest floor (collectable). */
  readonly branches: Instance[];
}

/** Trunk radius, used for collision and gathering. */
export const treeRadius = (t: { species: TreeSpecies; scale: number }): number =>
  (t.species === 'pine' ? 0.42 : 0.38) * t.scale;
export const rockRadius = (r: Instance): number => 0.62 * r.scale;

/** About 40 % of bushes carry wild berries. */
export const isBerryBush = (b: Instance): boolean => b.rank < 0.4;

/** True if (x, z) is inside a building footprint (+ margin). */
export function inBuildingFootprint(x: number, z: number, margin = 0): boolean {
  const houses: readonly HouseDef[] = [COTTAGE, ...VILLAGE_HOUSES];
  for (const h of houses) {
    const dx = x - h.x;
    const dz = z - h.z;
    const c = Math.cos(h.rotY);
    const s = Math.sin(h.rotY);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    // Cottage porch extends ~2.2 m in front of the door.
    const front = h.id === 'cottage' ? 2.4 : 0.6;
    if (
      Math.abs(lx) <= h.width / 2 + margin &&
      lz >= -h.depth / 2 - margin &&
      lz <= h.depth / 2 + front + margin
    ) {
      return true;
    }
  }
  return Math.hypot(x - WELL.x, z - WELL.z) < 1.4 + margin;
}

function pickSpecies(rng: Rng, x: number, z: number, density: number): TreeSpecies {
  const rim = Math.max(Math.abs(x), Math.abs(z)) > 58;
  const r = rng();
  if (rim) return r < 0.45 ? 'pine' : r < 0.7 ? 'maple' : r < 0.85 ? 'oak' : 'birch';
  // Patches of birch and maple, with some pines for contrast deep in the forest.
  const patch = fbm(x * 0.07, z * 0.07, WORLD_SEED + 21, 2);
  if (density > 0.6 && r < 0.14) return 'pine';
  if (patch > 0.15) return r < 0.6 ? 'birch' : 'maple';
  if (patch < -0.15) return r < 0.55 ? 'oak' : 'maple';
  return r < 0.45 ? 'maple' : r < 0.75 ? 'oak' : 'birch';
}

const nearGateRocks = (x: number, z: number, r: number): boolean =>
  GLADE_GATE_ROCKS.some((g) => Math.hypot(x - g.x, z - g.z) < r);

export function scatterValley(hf: Heightfield): ValleyScatter {
  const trees: TreeInstance[] = [];
  const rocks: Instance[] = [];
  const bushes: Instance[] = [];
  const grass: Instance[] = [];
  const flowers: Instance[] = [];
  const mushrooms: Instance[] = [];
  const glowMushrooms: Instance[] = [];
  const pumpkins: Instance[] = [];
  const standingStones: Instance[] = [];

  const grid = (cell: number, seed: number, fn: (x: number, z: number, rng: Rng) => void): void => {
    const rng = createRng(WORLD_SEED * 31 + seed);
    for (let gz = -WORLD_HALF; gz < WORLD_HALF; gz += cell) {
      for (let gx = -WORLD_HALF; gx < WORLD_HALF; gx += cell) {
        fn(gx + rng() * cell, gz + rng() * cell, rng);
      }
    }
  };

  const base = (x: number, z: number, rng: Rng, scale: number, variant = 0): Instance => ({
    x,
    z,
    y: hf.sample(x, z),
    scale,
    rotY: rng() * Math.PI * 2,
    variant,
    rank: rng(),
  });

  // ---- Trees ----
  grid(3, 1, (x, z, rng) => {
    const roll = rng();
    const density = forestDensity(x, z);
    if (roll > density * 0.82 + 0.022) return;
    if (inClearing(x, z, 1) || inBuildingFootprint(x, z, 3)) return;
    if (pathInfluence(x, z).edgeDistance < 1.7) return;
    if (lakeEllipse(x, z) < 1.08 || nearGateRocks(x, z, 2.6)) return;
    const h = hf.sample(x, z);
    if (h < 0.5 || h > 12) return;
    const species = pickSpecies(rng, x, z, density);
    const scale = 0.85 + rng() * 0.5;
    const tree = { ...base(x, z, rng, scale, Math.floor(rng() * 3)), species };
    if (!buildZoneAt(x, z, 1.5)) trees.push(tree);
  });
  // The glade's golden heart tree.
  trees.push({
    species: 'maple',
    x: HIDDEN_GLADE.x - 3.5,
    z: HIDDEN_GLADE.z + 1.5,
    y: hf.sample(HIDDEN_GLADE.x - 3.5, HIDDEN_GLADE.z + 1.5),
    scale: 1.75,
    rotY: 0.6,
    variant: 3,
    rank: 0,
  });

  // ---- Rocks ----
  grid(8, 2, (x, z, rng) => {
    if (rng() > 0.16 + forestDensity(x, z) * 0.12) return;
    if (inClearing(x, z) || inBuildingFootprint(x, z, 1.5)) return;
    if (pathInfluence(x, z).edgeDistance < 1.2) return;
    const h = hf.sample(x, z);
    if (h < 0.35 || lakeEllipse(x, z) < 1.02) return;
    const rock = base(x, z, rng, 0.45 + rng() * 0.75, Math.floor(rng() * 3));
    if (!buildZoneAt(x, z, 1)) rocks.push(rock);
  });
  {
    // Boulders along the river banks.
    const rng = createRng(WORLD_SEED + 77);
    const len = polylineLength(RIVER.points);
    for (let s = 6; s < len - 8; s += 5.5) {
      if (rng() > 0.5) continue;
      const p = samplePolyline(RIVER.points, s);
      const side = rng() < 0.5 ? -1 : 1;
      const off = RIVER.halfWidth + 0.9 + rng() * 0.8;
      const x = p.x - p.tz * off * side;
      const z = p.z + p.tx * off * side;
      if (inClearing(x, z) || pathInfluence(x, z).edgeDistance < 1) continue;
      rocks.push(base(x, z, rng, 0.5 + rng() * 0.5, Math.floor(rng() * 3)));
    }
    for (const g of GLADE_GATE_ROCKS) {
      rocks.push({ ...base(g.x, g.z, rng, 2.1, 1), rank: 0 });
    }
    // A ring of old standing stones in the glade.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const x = HIDDEN_GLADE.x + Math.cos(a) * 6.2;
      const z = HIDDEN_GLADE.z + Math.sin(a) * 6.2;
      if (Math.hypot(x - GLADE_POND.x, z - GLADE_POND.z) < GLADE_POND.radius + 1) continue;
      standingStones.push({ ...base(x, z, rng, 0.9 + rng() * 0.3, 0), rotY: -a, rank: 0 });
    }
  }

  // ---- Bushes ----
  grid(4.5, 3, (x, z, rng) => {
    const d = forestDensity(x, z);
    const edgeness = 1 - Math.abs(d - 0.45) * 2.2;
    if (rng() > Math.max(edgeness, 0) * 0.45 + 0.06) return;
    if (inClearing(x, z) || inBuildingFootprint(x, z, 1)) return;
    if (pathInfluence(x, z).edgeDistance < 0.9) return;
    const h = hf.sample(x, z);
    if (h < 0.4 || h > MAX_WALK_HEIGHT + 3) return;
    const bush = base(x, z, rng, 0.7 + rng() * 0.6, Math.floor(rng() * 3));
    if (!buildZoneAt(x, z, 0.8)) bushes.push(bush);
  });
  {
    const rng = createRng(WORLD_SEED + 91);
    const yard = [
      { x: 1.6, z: -5.2 },
      { x: 10.6, z: -5.4 },
      { x: 11, z: 1.2 },
      { x: 0.8, z: 0.4 },
    ];
    for (const p of yard) bushes.push(base(p.x, p.z, rng, 0.75, Math.floor(rng() * 3)));
  }

  // ---- Grass tufts ----
  grid(0.85, 4, (x, z, rng) => {
    const d = forestDensity(x, z);
    if (rng() > (1 - d * 0.75) * 0.85) return;
    const p = pathInfluence(x, z);
    if (p.road > 0.12 || p.trail > 0.35) return;
    if (inFarm(x, z, 0.6) || inBuildingFootprint(x, z, 0.3)) return;
    const h = hf.sample(x, z);
    if (h < 0.22 || h > 8) return;
    grass.push(base(x, z, rng, 0.7 + rng() * 0.6));
  });

  // ---- Flowers ----
  grid(2.1, 5, (x, z, rng) => {
    if (rng() > 0.24) return;
    if (forestDensity(x, z) > 0.4) return;
    if (pathInfluence(x, z).edgeDistance < 0.3) return;
    if (inFarm(x, z, 0.6) || inBuildingFootprint(x, z, 0.3)) return;
    const h = hf.sample(x, z);
    if (h < 0.35 || h > 6) return;
    flowers.push(base(x, z, rng, 0.8 + rng() * 0.5, Math.floor(rng() * 3)));
  });

  // ---- Mushrooms ----
  grid(3.4, 6, (x, z, rng) => {
    if (rng() > 0.13 || forestDensity(x, z) < 0.5) return;
    if (pathInfluence(x, z).edgeDistance < 0.5 || inClearing(x, z)) return;
    const h = hf.sample(x, z);
    if (h < 0.4 || h > MAX_WALK_HEIGHT) return;
    mushrooms.push(base(x, z, rng, 0.7 + rng() * 0.6));
  });
  {
    const rng = createRng(WORLD_SEED + 55);
    for (let i = 0; i < 18; i++) {
      const a = rng() * Math.PI * 2;
      const r = GLADE_POND.radius + 0.5 + rng() * 3.5;
      const x = GLADE_POND.x + Math.cos(a) * r;
      const z = GLADE_POND.z + Math.sin(a) * r;
      glowMushrooms.push(base(x, z, rng, 0.7 + rng() * 0.7));
    }
  }

  // ---- Pumpkins ----
  {
    const rng = createRng(WORLD_SEED + 33);
    const r = PUMPKIN_PATCH.radius;
    for (let gz = -r; gz <= r; gz += 1.15) {
      for (let gx = -r; gx <= r; gx += 1.15) {
        const x = PUMPKIN_PATCH.x + gx + (rng() - 0.5) * 0.5;
        const z = PUMPKIN_PATCH.z + gz + (rng() - 0.5) * 0.5;
        if (Math.hypot(x - PUMPKIN_PATCH.x, z - PUMPKIN_PATCH.z) > r || rng() > 0.75) continue;
        pumpkins.push(base(x, z, rng, 0.75 + rng() * 0.6, Math.floor(rng() * 3)));
      }
    }
    for (const p of [
      { x: 3.4, z: 1.9 },
      { x: 8.7, z: 1.8 },
      { x: 8.1, z: 2.3 },
    ]) {
      pumpkins.push(base(p.x, p.z, rng, 0.7, 0));
    }
  }

  // ---- Fallen branches (own seed, so the other layers stay put) ----
  const branches: Instance[] = [];
  grid(4, 8, (x, z, rng) => {
    const d = forestDensity(x, z);
    if (d < 0.15 || rng() > d * 0.75) return;
    const edge = pathInfluence(x, z).edgeDistance;
    if (edge < 0.6 || edge > 16) return;
    if (inClearing(x, z) || inBuildingFootprint(x, z, 1)) return;
    const h = hf.sample(x, z);
    if (h < 0.4 || h > MAX_WALK_HEIGHT - 0.5) return;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < treeRadius(t) + 0.6)) return;
    if (rocks.some((r) => Math.hypot(r.x - x, r.z - z) < 1.2 * r.scale + 0.4)) return;
    const branch = base(x, z, rng, 0.85 + rng() * 0.35, Math.floor(rng() * 2));
    if (!buildZoneAt(x, z, 0.5)) branches.push(branch);
  });

  return {
    branches,
    trees,
    rocks,
    bushes,
    grass,
    flowers,
    mushrooms,
    glowMushrooms,
    pumpkins,
    standingStones,
  };
}
