import { beforeAll, describe, expect, it } from 'vitest';
import { buildCollision } from '@/world/buildCollision';
import type { CollisionWorld } from '@/world/collision';
import {
  BRIDGE,
  COTTAGE,
  DOCK,
  FARM,
  HIDDEN_GLADE,
  LAKE,
  PLAYABLE_HALF,
  SPAWN,
  VILLAGE,
  WATER_LEVEL,
  WELL,
} from '@/world/layout/valley';
import { type ValleyScatter, scatterValley } from '@/world/scatter';
import { deckEnds, Heightfield } from '@/world/terrain/heightfield';
import { zoneAt } from '@/world/zones';

const PLAYER_RADIUS = 0.35;

let hf: Heightfield;
let scatter: ValleyScatter;
let world: CollisionWorld;

beforeAll(() => {
  hf = new Heightfield();
  scatter = scatterValley(hf);
  world = buildCollision(hf, scatter);
});

/** Flood-fill over a 0.5 m grid of positions the player can stand on. */
function reachableFrom(sx: number, sz: number): (x: number, z: number) => boolean {
  const step = 0.5;
  const n = Math.round((PLAYABLE_HALF * 2) / step) + 1;
  const idx = (x: number, z: number) =>
    Math.round((z + PLAYABLE_HALF) / step) * n + Math.round((x + PLAYABLE_HALF) / step);
  const seen = new Uint8Array(n * n);
  const free = (i: number, j: number) => {
    const x = -PLAYABLE_HALF + i * step;
    const z = -PLAYABLE_HALF + j * step;
    return world.isWalkable(x, z) && !world.overlaps(x, z, PLAYER_RADIUS);
  };
  const si = Math.round((sx + PLAYABLE_HALF) / step);
  const sj = Math.round((sz + PLAYABLE_HALF) / step);
  const queue = [sj * n + si];
  seen[sj * n + si] = 1;
  while (queue.length) {
    const cur = queue.pop()!;
    const i = cur % n;
    const j = (cur - i) / n;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
      const k = nj * n + ni;
      if (seen[k] || !free(ni, nj)) continue;
      seen[k] = 1;
      queue.push(k);
    }
  }
  return (x, z) => seen[idx(x, z)] === 1;
}

describe('valley terrain', () => {
  it('carves the lake and river below the water surface', () => {
    expect(hf.sample(LAKE.x, LAKE.z)).toBeLessThan(WATER_LEVEL - 1);
    expect(hf.sample(-10, -2)).toBeLessThan(WATER_LEVEL); // under the bridge
  });

  it('keeps the farm, cottage and village on dry, level ground', () => {
    for (const p of [FARM, COTTAGE, VILLAGE]) {
      const h = hf.sample(p.x, p.z);
      expect(h).toBeGreaterThan(0.8);
      expect(h).toBeLessThan(1.6);
    }
  });

  it('raises hills around the rim', () => {
    expect(hf.sample(0, -74)).toBeGreaterThan(5);
    expect(hf.sample(-74, 0)).toBeGreaterThan(5);
  });

  it('lands decks close to the terrain at their dry ends', () => {
    for (const end of deckEnds(BRIDGE)) {
      expect(Math.abs(hf.sample(end.x, end.z) - BRIDGE.height)).toBeLessThan(0.45);
    }
    const [dockLand] = deckEnds(DOCK);
    expect(Math.abs(hf.sample(dockLand.x, dockLand.z) - DOCK.height)).toBeLessThan(0.45);
  });

  it('interpolates continuously between grid vertices', () => {
    const a = hf.sample(3.1, 7.2);
    const b = hf.sample(3.11, 7.21);
    expect(Math.abs(a - b)).toBeLessThan(0.05);
  });
});

describe('valley scatter', () => {
  it('is deterministic', () => {
    const again = scatterValley(hf);
    expect(again.trees.length).toBe(scatter.trees.length);
    expect(again.trees[10]).toEqual(scatter.trees[10]);
  });

  it('stays within a sensible budget', () => {
    expect(scatter.trees.length).toBeGreaterThan(400);
    expect(scatter.trees.length).toBeLessThan(2200);
    expect(scatter.grass.length).toBeLessThan(26000);
    expect(scatter.rocks.length).toBeGreaterThan(20);
    expect(scatter.pumpkins.length).toBeGreaterThan(10);
  });

  it('keeps trees out of water and away from the cottage door', () => {
    for (const t of scatter.trees) expect(t.y).toBeGreaterThan(0.4);
    expect(world.overlaps(SPAWN.x, SPAWN.z, PLAYER_RADIUS)).toBe(false);
  });
});

describe('connected world', () => {
  it('spawns the player on walkable ground', () => {
    expect(world.isWalkable(SPAWN.x, SPAWN.z)).toBe(true);
  });

  it('reaches every area of the valley from the spawn point', () => {
    const reachable = reachableFrom(SPAWN.x, SPAWN.z);
    const targets: Record<string, [number, number]> = {
      farmFields: [FARM.x, FARM.z],
      forestRoadEnd: [10, -54],
      bridge: [BRIDGE.x, BRIDGE.z],
      dockEnd: [DOCK.x, DOCK.z + DOCK.length / 2 - 0.6],
      lakeNorthShore: [36, 27],
      village: [WELL.x, WELL.z + 2.5],
      hiddenGlade: [HIDDEN_GLADE.x, HIDDEN_GLADE.z + 4],
    };
    const unreachable = Object.entries(targets)
      .filter(([, [x, z]]) => !reachable(x, z))
      .map(([name]) => name);
    expect(unreachable).toEqual([]);
  });

  it('does not let the player walk into the lake', () => {
    expect(world.isWalkable(LAKE.x, LAKE.z)).toBe(false);
  });
});

describe('zones', () => {
  it('names each area', () => {
    expect(zoneAt(FARM.x, FARM.z)).toBe('farm');
    expect(zoneAt(LAKE.x, LAKE.z)).toBe('lake');
    expect(zoneAt(VILLAGE.x, VILLAGE.z)).toBe('village');
    expect(zoneAt(HIDDEN_GLADE.x, HIDDEN_GLADE.z)).toBe('glade');
    expect(zoneAt(0, -45)).toBe('forest');
  });
});
