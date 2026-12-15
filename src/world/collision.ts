import type { Vec2 } from '../core/math';
import {
  MAX_WALK_HEIGHT,
  PLAYABLE_HALF,
  SHORE_MARGIN,
  WATER_LEVEL,
  type DeckDef,
} from './layout/valley';
import type { Heightfield } from './terrain/heightfield';

/**
 * Lightweight kinematic collision for the player and (later) NPCs and animals: circles for
 * trees/rocks/posts, oriented boxes for buildings and fences, "walk surfaces" for decks
 * (bridge, dock) over water, plus terrain rules (no swimming, no climbing the rim hills).
 *
 * Box rotation follows Three.js `rotation.y`: local +z maps to world (sin r, cos r).
 */

export interface CircleCollider {
  readonly kind: 'circle';
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

export interface BoxCollider {
  readonly kind: 'box';
  readonly x: number;
  readonly z: number;
  /** Half extents along local x / local z. */
  readonly hx: number;
  readonly hz: number;
  readonly rotY: number;
}

export type Collider = CircleCollider | BoxCollider;

interface Entry {
  readonly c: Collider;
  stamp: number;
  enabled: boolean;
}

const CELL = 4;
const key = (ix: number, iz: number): number => (ix + 1024) * 4096 + (iz + 1024);

export class CollisionWorld {
  private readonly cells = new Map<number, Entry[]>();
  private readonly decks: DeckDef[] = [];
  private readonly scratch: Entry[] = [];
  private stamp = 0;
  private count = 0;
  /** Colliders registered with a tag (e.g. a tree's scatter instance) can be switched off. */
  private readonly tagged = new Map<object, Entry>();

  constructor(private readonly ground: Heightfield) {}

  get colliderCount(): number {
    return this.count;
  }

  addCircle(x: number, z: number, r: number, tag?: object): Collider {
    return this.insert({ kind: 'circle', x, z, r }, tag);
  }

  addBox(x: number, z: number, hx: number, hz: number, rotY: number, tag?: object): Collider {
    return this.insert({ kind: 'box', x, z, hx, hz, rotY }, tag);
  }

  /** Removes the collider registered with `tag` for good (e.g. a demolished structure). */
  remove(tag: object): boolean {
    const e = this.tagged.get(tag);
    if (!e) return false;
    this.tagged.delete(tag);
    const { x0, x1, z0, z1 } = this.cellRange(e.c);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = key(ix, iz);
        const list = this.cells.get(k);
        if (!list) continue;
        const i = list.indexOf(e);
        if (i >= 0) list.splice(i, 1);
        if (list.length === 0) this.cells.delete(k);
      }
    }
    this.count--;
    return true;
  }

  private cellRange(c: Collider): { x0: number; x1: number; z0: number; z1: number } {
    const radius = c.kind === 'circle' ? c.r : Math.hypot(c.hx, c.hz);
    return {
      x0: Math.floor((c.x - radius) / CELL),
      x1: Math.floor((c.x + radius) / CELL),
      z0: Math.floor((c.z - radius) / CELL),
      z1: Math.floor((c.z + radius) / CELL),
    };
  }

  addWalkSurface(deck: DeckDef): void {
    this.decks.push(deck);
  }

  /** Enables or disables the collider registered with `tag`. Returns false if none. */
  setEnabled(tag: object, enabled: boolean): boolean {
    const e = this.tagged.get(tag);
    if (!e) return false;
    e.enabled = enabled;
    return true;
  }

  hasCollider(tag: object): boolean {
    return this.tagged.has(tag);
  }

  private insert(c: Collider, tag?: object): Collider {
    const entry: Entry = { c, stamp: -1, enabled: true };
    if (tag) this.tagged.set(tag, entry);
    const { x0, x1, z0, z1 } = this.cellRange(c);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = key(ix, iz);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        list.push(entry);
      }
    }
    this.count++;
    return c;
  }

  /** Colliders whose cells overlap the circle (x, z, r). Returned array is reused. */
  query(x: number, z: number, r: number): readonly Collider[] {
    this.stamp++;
    const out = this.scratch;
    out.length = 0;
    const x0 = Math.floor((x - r) / CELL);
    const x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL);
    const z1 = Math.floor((z + r) / CELL);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const list = this.cells.get(key(ix, iz));
        if (!list) continue;
        for (const e of list) {
          if (e.stamp === this.stamp || !e.enabled) continue;
          e.stamp = this.stamp;
          out.push(e);
        }
      }
    }
    return out.map((e) => e.c);
  }

  /** The deck (bridge/dock) under a point, if any. */
  deckAt(x: number, z: number): DeckDef | null {
    for (const d of this.decks) {
      const dx = x - d.x;
      const dz = z - d.z;
      const c = Math.cos(d.rotY);
      const s = Math.sin(d.rotY);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) <= d.width / 2 && Math.abs(lz) <= d.length / 2) return d;
    }
    return null;
  }

  /** Height the player stands at: terrain, or a deck when on one. */
  groundHeight(x: number, z: number): number {
    const t = this.ground.sample(x, z);
    const deck = this.deckAt(x, z);
    return deck ? Math.max(deck.height, t) : t;
  }

  /** Dry, in-bounds, not on the rim hills — or on a deck. Ignores colliders. */
  isWalkable(x: number, z: number): boolean {
    if (Math.abs(x) > PLAYABLE_HALF || Math.abs(z) > PLAYABLE_HALF) return false;
    if (this.deckAt(x, z)) return true;
    const h = this.ground.sample(x, z);
    return h >= WATER_LEVEL + SHORE_MARGIN && h <= MAX_WALK_HEIGHT;
  }

  /** True if a circle of `radius` at (x, z) overlaps any collider. */
  overlaps(x: number, z: number, radius: number): boolean {
    for (const c of this.query(x, z, radius + 3)) {
      if (penetration(c, x, z, radius, null)) return true;
    }
    return false;
  }

  /**
   * Moves a circle from (px, pz) toward (nx, nz): pushes it out of colliders, then slides along
   * water edges / bounds if the target is not walkable. Writes the result to `out`.
   */
  resolve(px: number, pz: number, nx: number, nz: number, radius: number, out: Vec2): void {
    let x = nx;
    let z = nz;
    const push = { x: 0, z: 0 };
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const c of this.query(x, z, radius + 3)) {
        if (penetration(c, x, z, radius, push)) {
          x += push.x;
          z += push.z;
          moved = true;
        }
      }
      if (!moved) break;
    }

    if (this.isWalkable(x, z)) {
      out.x = x;
      out.z = z;
    } else if (this.isWalkable(x, pz)) {
      out.x = x;
      out.z = pz;
    } else if (this.isWalkable(px, z)) {
      out.x = px;
      out.z = z;
    } else {
      out.x = px;
      out.z = pz;
    }
  }
}

/**
 * If a circle overlaps the collider, writes the minimal push-out vector to `push` (when given)
 * and returns true.
 */
export function penetration(
  c: Collider,
  x: number,
  z: number,
  radius: number,
  push: Vec2 | null,
): boolean {
  if (c.kind === 'circle') {
    const dx = x - c.x;
    const dz = z - c.z;
    const min = radius + c.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) return false;
    if (push) {
      const d = Math.sqrt(d2);
      if (d > 1e-6) {
        push.x = (dx / d) * (min - d);
        push.z = (dz / d) * (min - d);
      } else {
        push.x = min;
        push.z = 0;
      }
    }
    return true;
  }

  // Oriented box: work in the box's local frame.
  const cos = Math.cos(c.rotY);
  const sin = Math.sin(c.rotY);
  const wx = x - c.x;
  const wz = z - c.z;
  const lx = wx * cos - wz * sin;
  const lz = wx * sin + wz * cos;
  const qx = Math.max(-c.hx, Math.min(c.hx, lx));
  const qz = Math.max(-c.hz, Math.min(c.hz, lz));
  let dx = lx - qx;
  let dz = lz - qz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= radius * radius) return false;
  if (push) {
    let px: number;
    let pz: number;
    if (d2 > 1e-12) {
      const d = Math.sqrt(d2);
      px = (dx / d) * (radius - d);
      pz = (dz / d) * (radius - d);
    } else {
      // Centre is inside the box: leave through the nearest face.
      const ox = c.hx - Math.abs(lx);
      const oz = c.hz - Math.abs(lz);
      dx = lx >= 0 ? 1 : -1;
      dz = lz >= 0 ? 1 : -1;
      if (ox < oz) {
        px = dx * (ox + radius);
        pz = 0;
      } else {
        px = 0;
        pz = dz * (oz + radius);
      }
    }
    // Back to world space.
    push.x = px * cos + pz * sin;
    push.z = -px * sin + pz * cos;
  }
  return true;
}
