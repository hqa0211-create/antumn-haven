import {
  type BuildableDef,
  type BuildableId,
  BUILDABLES,
  CHEST_SLOTS,
  type Cost,
  MAX_STRUCTURES,
  SNAP_STEP,
  type SnapMode,
} from '../../data/buildings';
import { ITEMS } from '../../data/items';
import { type Collider, penetration } from '../../world/collision';
import { BUILD_ZONES, type BuildZone, WATER_LEVEL } from '../../world/layout/valley';
import { createInventory, type InventoryState } from '../inventory/inventory.state';
import { addItem, countItem, removeItem } from '../inventory/inventory.system';
import type { BuildingState, PlacedStructure } from './building.state';

/**
 * Building rules: footprints, grid snapping, placement checks, costs, chests. Pure functions on
 * `BuildingState` (mutated in place), no rendering, so they're unit-tested directly.
 */

const TAU = Math.PI * 2;

/** An oriented rectangle on the ground: centre, half extents along local x / z, rotation. */
export interface Footprint {
  readonly x: number;
  readonly z: number;
  readonly hw: number;
  readonly hd: number;
  readonly rot: number;
}

export function footprintOf(type: BuildableId, x: number, z: number, rot: number): Footprint {
  const def = BUILDABLES[type];
  return { x, z, hw: def.w / 2, hd: def.d / 2, rot };
}

/** Local (lx, lz) → world, matching Three.js `rotation.y` and the collision world. */
export function toWorld(fp: Footprint, lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(fp.rot);
  const s = Math.sin(fp.rot);
  return { x: fp.x + lx * c + lz * s, z: fp.z - lx * s + lz * c };
}

export function corners(fp: Footprint): { x: number; z: number }[] {
  return [
    toWorld(fp, -fp.hw, -fp.hd),
    toWorld(fp, fp.hw, -fp.hd),
    toWorld(fp, fp.hw, fp.hd),
    toWorld(fp, -fp.hw, fp.hd),
  ];
}

/** True if (x, z) lies inside the footprint grown by `pad`. */
export function footprintContains(fp: Footprint, x: number, z: number, pad = 0): boolean {
  const c = Math.cos(fp.rot);
  const s = Math.sin(fp.rot);
  const dx = x - fp.x;
  const dz = z - fp.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= fp.hw + pad && Math.abs(lz) <= fp.hd + pad;
}

/** Separating-axis test for two footprints (touching edges don't count as overlapping). */
export function footprintsOverlap(a: Footprint, b: Footprint): boolean {
  const ca = corners(a);
  const cb = corners(b);
  for (const r of [a.rot, b.rot]) {
    const axes = [
      { x: Math.cos(r), z: -Math.sin(r) },
      { x: Math.sin(r), z: Math.cos(r) },
    ];
    for (const ax of axes) {
      let aMin = Infinity;
      let aMax = -Infinity;
      let bMin = Infinity;
      let bMax = -Infinity;
      for (const p of ca) {
        const v = p.x * ax.x + p.z * ax.z;
        aMin = Math.min(aMin, v);
        aMax = Math.max(aMax, v);
      }
      for (const p of cb) {
        const v = p.x * ax.x + p.z * ax.z;
        bMin = Math.min(bMin, v);
        bMax = Math.max(bMax, v);
      }
      if (aMax <= bMin + 1e-6 || bMax <= aMin + 1e-6) return false;
    }
  }
  return true;
}

/** Does a world collider (a tree, a post, a wall) reach into the footprint? */
export function footprintHitsCollider(fp: Footprint, c: Collider): boolean {
  const box = { kind: 'box', x: fp.x, z: fp.z, hx: fp.hw, hz: fp.hd, rotY: fp.rot } as const;
  if (c.kind === 'circle') return penetration(box, c.x, c.z, c.r, null);
  return footprintsOverlap(fp, { x: c.x, z: c.z, hw: c.hx, hd: c.hz, rot: c.rotY });
}

/**
 * The footprint used between structures: fences and gates leave their post ends out, so two can
 * meet at a corner or a T without counting as overlapping.
 */
export function jointFootprint(type: BuildableId, x: number, z: number, rot: number): Footprint {
  const fp = grow(footprintOf(type, x, z, rot), -0.03);
  return BUILDABLES[type].category === 'fences'
    ? { ...fp, hw: Math.max(0.05, fp.hw - BUILDABLES[type].d / 2) }
    : fp;
}

/** Grows (or with a negative amount, shrinks) a footprint on every side. */
export const grow = (fp: Footprint, by: number): Footprint => ({
  ...fp,
  hw: Math.max(0.01, fp.hw + by),
  hd: Math.max(0.01, fp.hd + by),
});

// ------------------------------------------------------------------ snapping

export const normalizeAngle = (r: number): number => ((r % TAU) + TAU) % TAU;

/** Rounds a rotation to the nearest multiple of `step`. */
export const snapAngle = (r: number, step: number): number =>
  normalizeAngle(Math.round(r / step) * step);

/** Quarter turns if `rot` is (nearly) a multiple of 90°, else null. */
function quarterTurns(rot: number): number | null {
  const q = rot / (Math.PI / 2);
  const k = Math.round(q);
  return Math.abs(q - k) < 1e-3 ? ((k % 4) + 4) % 4 : null;
}

/**
 * Snaps a structure's centre to the placement grid. Along each axis, pieces at least most of a
 * grid step long line their edges up with grid lines (houses sit square in the grid, fences join
 * end to end); thin pieces centre on a grid line (a fence runs along it). Turned at an angle,
 * the centre snaps. Free placement leaves the position as it is.
 */
export function snapPosition(
  type: BuildableId,
  x: number,
  z: number,
  rot: number,
  mode: SnapMode,
): { x: number; z: number } {
  const step = SNAP_STEP[mode];
  if (!step) return { x, z };
  const def = BUILDABLES[type];
  const q = quarterTurns(rot);
  const ex = q === null ? 0 : q % 2 === 0 ? def.w : def.d;
  const ez = q === null ? 0 : q % 2 === 0 ? def.d : def.w;
  const axis = (v: number, e: number): number =>
    e < step * 0.75 ? Math.round(v / step) * step : Math.round((v - e / 2) / step) * step + e / 2;
  return { x: round3(axis(x, ex)), z: round3(axis(z, ez)) };
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------ placement checks

export type PlaceProblem = 'outside' | 'water' | 'uneven' | 'blocked' | 'full' | 'cost';

export interface PlacementCheck {
  /** The spot is fine and (unless moving) the player can pay. */
  readonly ok: boolean;
  readonly problem: PlaceProblem | null;
  /** What to tell the player (empty when ok). */
  readonly message: string;
  readonly zone: BuildZone | null;
  /** Height the structure stands at (lowest ground under it). */
  readonly y: number;
  /** Resources still needed (empty if affordable or moving). */
  readonly missing: readonly Cost[];
}

/** What the placement check needs from the world. */
export interface PlacementWorld {
  /** Raw terrain height (below WATER_LEVEL = water). */
  terrainHeight(x: number, z: number): number;
  /** Colliders near a point: trees, rocks, props, walls (and placed structures). */
  colliders(x: number, z: number, radius: number): readonly Collider[];
}

/** The building plot holding the whole footprint, if any. */
export function zoneFor(fp: Footprint): BuildZone | null {
  const pts = corners(fp);
  for (const zone of BUILD_ZONES) {
    if (pts.every((p) => p.x >= zone.x0 && p.x <= zone.x1 && p.z >= zone.z0 && p.z <= zone.z1))
      return zone;
  }
  return null;
}

/** Ground under the footprint: lowest and highest terrain height. */
export function groundRange(
  fp: Footprint,
  height: (x: number, z: number) => number,
): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const [u, v] of [
    [0, 0],
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ] as const) {
    const p = toWorld(fp, u * fp.hw, v * fp.hd);
    const h = height(p.x, p.z);
    min = Math.min(min, h);
    max = Math.max(max, h);
  }
  return { min, max };
}

/** Resources the player is short of for `def` (empty if they can afford it). */
export function missingCost(inv: InventoryState, def: BuildableDef): Cost[] {
  const out: Cost[] = [];
  for (const c of def.cost) {
    const have = countItem(inv, c.item);
    if (have < c.qty) out.push({ item: c.item, qty: c.qty - have });
  }
  return out;
}

export const describeMissing = (missing: readonly Cost[]): string =>
  'Need ' + missing.map((m) => `${m.qty} more ${ITEMS[m.item].name.toLowerCase()}`).join(', ');

/**
 * Can `type` stand at (x, z, rot)? Checks, in order: inside a building plot, dry and level
 * enough ground, nothing in the way (other structures, trees, rocks, props), room on the farm,
 * and (when `inventory` is given) that the player can pay. `ignoreId` skips a structure being
 * moved.
 */
export function checkPlacement(
  state: BuildingState,
  type: BuildableId,
  x: number,
  z: number,
  rot: number,
  world: PlacementWorld,
  inventory: InventoryState | null,
  ignoreId: number | null = null,
): PlacementCheck {
  const def = BUILDABLES[type];
  const fp = footprintOf(type, x, z, rot);
  const ground = groundRange(fp, (px, pz) => world.terrainHeight(px, pz));
  const fail = (problem: PlaceProblem, message: string, zone: BuildZone | null = null) => ({
    ok: false,
    problem,
    message,
    zone,
    y: ground.min,
    missing: [],
  });

  const zone = zoneFor(fp);
  if (!zone) return fail('outside', 'Build inside a building plot');
  if (ground.min < WATER_LEVEL + 0.1) return fail('water', 'Too close to the water', zone);
  if (ground.max - ground.min > def.maxStep)
    return fail('uneven', 'The ground is too uneven here', zone);

  // Other structures (by footprint, so gates and furniture count too). Touching is fine.
  const probe = grow(fp, -0.03);
  const mine = jointFootprint(type, x, z, rot);
  for (const s of state.structures.values()) {
    if (s.id === ignoreId) continue;
    if (footprintsOverlap(mine, jointFootprint(s.type, s.x, s.z, s.rot)))
      return fail('blocked', `The ${BUILDABLES[s.type].name.toLowerCase()} is in the way`, zone);
  }
  // Trees, rocks, props and walls.
  for (const c of world.colliders(x, z, Math.hypot(fp.hw, fp.hd) + 1)) {
    if (footprintHitsCollider(probe, c)) return fail('blocked', 'Something is in the way', zone);
  }
  if (ignoreId === null && state.structures.size >= MAX_STRUCTURES)
    return fail('full', 'Your farm can’t hold any more structures', zone);

  const missing = inventory ? missingCost(inventory, def) : [];
  if (missing.length)
    return {
      ok: false,
      problem: 'cost',
      message: describeMissing(missing),
      zone,
      y: ground.min,
      missing,
    };
  return { ok: true, problem: null, message: '', zone, y: ground.min, missing: [] };
}

// ------------------------------------------------------------------ costs & structures

/** Takes the cost from the bag. Returns false, changing nothing, if the player is short. */
export function payCost(inv: InventoryState, def: BuildableDef): boolean {
  if (missingCost(inv, def).length) return false;
  for (const c of def.cost) removeItem(inv, c.item, c.qty);
  return true;
}

/** Gives the cost back. Returns what didn't fit in the bag. */
export function refundCost(inv: InventoryState, def: BuildableDef): Cost[] {
  const lost: Cost[] = [];
  for (const c of def.cost) {
    const added = addItem(inv, c.item, c.qty);
    if (added < c.qty) lost.push({ item: c.item, qty: c.qty - added });
  }
  return lost;
}

export function placeStructure(
  state: BuildingState,
  type: BuildableId,
  x: number,
  z: number,
  rot: number,
): PlacedStructure {
  const s: PlacedStructure = { id: state.nextId++, type, x, z, rot: normalizeAngle(rot) };
  state.structures.set(s.id, s);
  if (type === 'storageChest') state.chests.set(s.id, createInventory(CHEST_SLOTS));
  return s;
}

export function isChestEmpty(state: BuildingState, id: number): boolean {
  const inv = state.chests.get(id);
  return !inv || inv.slots.every((s) => !s);
}

/** Removes a structure (a chest must be empty). Returns it, or null if it can't go. */
export function removeStructure(state: BuildingState, id: number): PlacedStructure | null {
  const s = state.structures.get(id);
  if (!s) return null;
  if (s.type === 'storageChest' && !isChestEmpty(state, id)) return null;
  state.structures.delete(id);
  state.chests.delete(id);
  return s;
}

/** The structure under (x, z) (grown by `pad`); the smallest wins where they overlap. */
export function structureAt(
  state: BuildingState,
  x: number,
  z: number,
  pad = 0.25,
): PlacedStructure | null {
  let best: PlacedStructure | null = null;
  let bestArea = Infinity;
  for (const s of state.structures.values()) {
    const fp = footprintOf(s.type, s.x, s.z, s.rot);
    if (!footprintContains(fp, x, z, pad)) continue;
    const area = fp.hw * fp.hd;
    if (area < bestArea) {
      best = s;
      bestArea = area;
    }
  }
  return best;
}

// ------------------------------------------------------------------ chests

/** Moves the stack in `from.slots[slot]` into `to` (as much as fits). Returns how many moved. */
export function transferSlot(from: InventoryState, to: InventoryState, slot: number): number {
  const s = from.slots[slot];
  if (!s) return 0;
  const moved = addItem(to, s.item, s.qty);
  s.qty -= moved;
  if (s.qty <= 0) from.slots[slot] = null;
  return moved;
}

/** Moves every stack it can from `from` to `to` (tools stay in the bag). Returns items moved. */
export function transferAll(from: InventoryState, to: InventoryState, keepTools: boolean): number {
  let n = 0;
  from.slots.forEach((s, i) => {
    if (s && !(keepTools && ITEMS[s.item].category === 'tool')) n += transferSlot(from, to, i);
  });
  return n;
}
