import { describe, expect, it } from 'vitest';
import {
  BUILD_CATEGORIES,
  BUILDABLE_IDS,
  BUILDABLES,
  type BuildableId,
  CHEST_SLOTS,
} from '@/data/buildings';
import { deserializeBuilding, serializeBuilding } from '@/gameplay/building/building.save';
import { createBuildingState, type PlacedStructure } from '@/gameplay/building/building.state';
import {
  checkPlacement,
  corners,
  footprintOf,
  footprintsOverlap,
  type PlacementWorld,
  placeStructure,
  removeStructure,
  snapPosition,
  structureAt,
  transferAll,
  transferSlot,
  zoneFor,
} from '@/gameplay/building/building.system';
import {
  BuildingController,
  type StructureColliders,
} from '@/gameplay/building/BuildingController';
import { createInventory, type InventoryState } from '@/gameplay/inventory/inventory.state';
import { addItem, countItem } from '@/gameplay/inventory/inventory.system';
import { type Collider, CollisionWorld } from '@/world/collision';
import { BUILD_ZONES, buildZoneAt, FARM } from '@/world/layout/valley';
import { scatterValley } from '@/world/scatter';
import { Heightfield } from '@/world/terrain/heightfield';

const NORTH = BUILD_ZONES[0]!;
const flat: PlacementWorld = { terrainHeight: () => 1.3, colliders: () => [] };
const Q = Math.PI / 2;

function richBag(): InventoryState {
  const inv = createInventory();
  addItem(inv, 'hammer', 1);
  addItem(inv, 'wood', 99);
  addItem(inv, 'stone', 40);
  addItem(inv, 'branch', 30);
  addItem(inv, 'pumpkin', 3);
  return inv;
}

/** Colliders kept in a plain list (what the feature does with the collision world). */
function fakeColliders(): StructureColliders & { live: Set<number>; off: Set<number> } {
  const live = new Set<number>();
  const off = new Set<number>();
  return {
    live,
    off,
    add: (s) => live.add(s.id),
    remove: (s) => {
      live.delete(s.id);
      off.delete(s.id);
    },
    setEnabled: (s, on) => (on ? off.delete(s.id) : off.add(s.id)),
  };
}

describe('building data', () => {
  it('offers houses, coops, chests, fences, lamps and furniture, each with a cost', () => {
    for (const id of [
      'woodenHouse',
      'chickenCoop',
      'storageChest',
      'fence',
      'lampPost',
    ] satisfies BuildableId[])
      expect(BUILDABLES[id]).toBeDefined();
    const cats = new Set(BUILDABLE_IDS.map((id) => BUILDABLES[id].category));
    expect([...cats].sort()).toEqual(BUILD_CATEGORIES.map((c) => c.id).sort());
    expect(BUILDABLE_IDS.filter((id) => BUILDABLES[id].category === 'furniture').length).toBe(4);
    for (const id of BUILDABLE_IDS) {
      const def = BUILDABLES[id];
      expect(def.cost.length).toBeGreaterThan(0);
      expect(def.w).toBeGreaterThan(0);
      expect(def.d).toBeGreaterThan(0);
    }
  });

  it('every piece fits inside every building plot', () => {
    for (const zone of BUILD_ZONES) {
      const cx = (zone.x0 + zone.x1) / 2;
      const cz = (zone.z0 + zone.z1) / 2;
      for (const id of BUILDABLE_IDS) expect(zoneFor(footprintOf(id, cx, cz, 0))?.id).toBe(zone.id);
    }
  });
});

describe('building plots', () => {
  it('stay clear of the farm field', () => {
    for (const z of BUILD_ZONES) {
      const apart =
        z.x1 < FARM.x - FARM.width / 2 - 1 ||
        z.x0 > FARM.x + FARM.width / 2 + 1 ||
        z.z1 < FARM.z - FARM.depth / 2 - 1 ||
        z.z0 > FARM.z + FARM.depth / 2 + 1;
      expect(apart).toBe(true);
    }
  });

  it('grow no trees, rocks, bushes or branches, and are gently sloped', () => {
    const hf = new Heightfield();
    const sc = scatterValley(hf);
    for (const list of [sc.trees, sc.rocks, sc.bushes, sc.branches])
      for (const i of list) expect(buildZoneAt(i.x, i.z)).toBeNull();
    for (const z of BUILD_ZONES) {
      let min = Infinity;
      let max = -Infinity;
      for (let x = z.x0; x <= z.x1; x += 1)
        for (let y = z.z0; y <= z.z1; y += 1) {
          const h = hf.sample(x, y);
          min = Math.min(min, h);
          max = Math.max(max, h);
        }
      expect(min).toBeGreaterThan(0.5);
      expect(max - min).toBeLessThan(0.8);
    }
  });
});

describe('footprints and snapping', () => {
  it('turns footprints like Three.js rotation.y', () => {
    const c = corners({ x: 0, z: 0, hw: 1, hd: 0.5, rot: Q });
    // Local +x (1, 0) turns to world (0, -1); local +z to world (1, 0).
    const xs = c.map((p) => Math.round(p.x * 100) / 100).sort((a, b) => a - b);
    const zs = c.map((p) => Math.round(p.z * 100) / 100).sort((a, b) => a - b);
    expect(xs).toEqual([-0.5, -0.5, 0.5, 0.5]);
    expect(zs).toEqual([-1, -1, 1, 1]);
  });

  it('fences meeting end to end or at a corner do not overlap; crossing ones do', () => {
    const a = footprintOf('fence', 10, -10, 0);
    expect(footprintsOverlap(a, footprintOf('fence', 12, -10, 0))).toBe(false);
    // A corner: a turned fence starting at a's east end.
    expect(footprintsOverlap(a, footprintOf('fence', 11.12, -11, Q))).toBe(false);
    expect(footprintsOverlap(a, footprintOf('fence', 10, -10, Q))).toBe(true);
    expect(footprintsOverlap(a, footprintOf('fence', 11.5, -10, 0))).toBe(true);
    // Rotated 45°, close but clear vs. cutting across.
    expect(footprintsOverlap(a, footprintOf('chair', 10.6, -9.2, Math.PI / 4))).toBe(false);
    expect(footprintsOverlap(a, footprintOf('chair', 10.6, -9.9, Math.PI / 4))).toBe(true);
  });

  it('lines buildings up with the grid and runs fences along grid lines', () => {
    const house = snapPosition('woodenHouse', 14.34, -11.1, 0, '1');
    // 5.4 m wide: its west edge lands on a whole metre.
    expect((house.x - 2.7) % 1).toBeCloseTo(0, 6);
    expect(Math.abs((house.z - 2.4) % 1)).toBeCloseTo(0, 6);
    // Turned a quarter, width and depth swap.
    const turned = snapPosition('woodenHouse', 14.34, -11.1, Q, '1');
    expect(Math.abs((turned.x - 2.4) % 1)).toBeCloseTo(0, 6);
    // A fence: centred on whole metres along its length, on a grid line across it.
    expect(snapPosition('fence', 12.4, -9.8, 0, '1')).toEqual({ x: 12, z: -10 });
    expect(snapPosition('fence', 12.4, -9.8, 0, '0.5')).toEqual({ x: 12.5, z: -10 });
    // Free placement keeps the exact spot; at 45° the centre snaps.
    expect(snapPosition('fence', 12.37, -9.81, 0, 'free')).toEqual({ x: 12.37, z: -9.81 });
    expect(snapPosition('bench', 12.37, -9.81, Math.PI / 4, '1')).toEqual({ x: 12, z: -10 });
  });
});

describe('placement checks', () => {
  const inv = richBag();

  it('accepts a spot inside a plot and refuses one outside', () => {
    const st = createBuildingState();
    expect(checkPlacement(st, 'woodenHouse', 18, -11.5, 0, flat, inv)).toMatchObject({
      ok: true,
      zone: { id: NORTH.id },
    });
    const out = checkPlacement(st, 'woodenHouse', FARM.x, FARM.z, 0, flat, inv);
    expect(out).toMatchObject({ ok: false, problem: 'outside' });
    // Hanging over the edge of the plot.
    expect(checkPlacement(st, 'woodenHouse', NORTH.x1 - 1, -11, 0, flat, inv).problem).toBe(
      'outside',
    );
  });

  it('refuses water, steep ground and things in the way', () => {
    const st = createBuildingState();
    const wet: PlacementWorld = { terrainHeight: () => -0.2, colliders: () => [] };
    expect(checkPlacement(st, 'bench', 18, -11, 0, wet, inv).problem).toBe('water');
    const steep: PlacementWorld = { terrainHeight: (x) => x * 0.6, colliders: () => [] };
    expect(checkPlacement(st, 'woodenHouse', 18, -11, 0, steep, inv).problem).toBe('uneven');
    const tree: Collider = { kind: 'circle', x: 18.5, z: -11, r: 0.4 };
    const woods: PlacementWorld = { terrainHeight: () => 1.3, colliders: () => [tree] };
    expect(checkPlacement(st, 'woodenHouse', 18, -11, 0, woods, inv)).toMatchObject({
      problem: 'blocked',
      message: 'Something is in the way',
    });
    placeStructure(st, 'storageChest', 20, -9, 0);
    expect(checkPlacement(st, 'woodenHouse', 18.6, -10, 0, flat, inv)).toMatchObject({
      problem: 'blocked',
      message: 'The storage chest is in the way',
    });
  });

  it('says what is missing when the player cannot pay', () => {
    const st = createBuildingState();
    const poor = createInventory();
    addItem(poor, 'wood', 26);
    const c = checkPlacement(st, 'woodenHouse', 18, -11.5, 0, flat, poor);
    expect(c.problem).toBe('cost');
    expect(c.missing).toEqual([
      { item: 'wood', qty: 4 },
      { item: 'stone', qty: 12 },
      { item: 'branch', qty: 6 },
    ]);
    expect(c.message).toBe('Need 4 more wood, 12 more stone, 6 more branch');
    // Moving costs nothing, and a structure doesn't block itself.
    const s = placeStructure(st, 'woodenHouse', 18, -11.5, 0);
    expect(checkPlacement(st, 'woodenHouse', 18.5, -11.5, 0, flat, null, s.id).ok).toBe(true);
  });

  it('works with real colliders: the farm fence and plot signs block, open meadow does not', () => {
    const hf = new Heightfield();
    const world = new CollisionWorld(hf);
    world.addCircle(25, -12, 0.5);
    const real: PlacementWorld = {
      terrainHeight: (x, z) => hf.sample(x, z),
      colliders: (x, z, r) => world.query(x, z, r),
    };
    const st = createBuildingState();
    expect(checkPlacement(st, 'chickenCoop', 25, -12, 0, real, inv).problem).toBe('blocked');
    expect(checkPlacement(st, 'chickenCoop', 20, -12, 0, real, inv).ok).toBe(true);
  });
});

describe('BuildingController', () => {
  const setup = () => {
    const state = createBuildingState();
    const inv = richBag();
    const cols = fakeColliders();
    const events: string[] = [];
    const c = new BuildingController(state, inv, flat, cols, {
      onPlaced: (s, moved) => events.push(`${moved ? 'moved' : 'placed'}:${s.type}`),
      onRemoved: (s) => events.push(`removed:${s.type}`),
      onRotated: (s) => events.push(`rotated:${s.type}`),
      onDenied: (m) => events.push(`denied:${m}`),
    });
    return { state, inv, cols, events, c };
  };

  it('needs a hammer to open build mode', () => {
    const { c, inv, events } = setup();
    inv.slots[0] = null; // the hammer
    expect(c.open()).toBe(false);
    expect(events).toEqual(['denied:You need a hammer to build']);
    addItem(inv, 'hammer', 1);
    expect(c.open()).toBe(true);
    expect(c.mode.kind).toBe('browse');
  });

  it('previews, builds (paying the cost) and returns to the menu after a building', () => {
    const { c, inv, state, cols, events } = setup();
    c.open();
    c.choose('woodenHouse', 17.8, -11.3);
    const p = c.placing!;
    expect(p.check.ok).toBe(true);
    expect((p.x - 2.7) % 1).toBeCloseTo(0, 6);
    const wood = countItem(inv, 'wood');
    const s = c.confirm()!;
    expect(s.type).toBe('woodenHouse');
    expect(countItem(inv, 'wood')).toBe(wood - 30);
    expect(countItem(inv, 'stone')).toBe(40 - 12);
    expect(state.structures.size).toBe(1);
    expect(cols.live.has(s.id)).toBe(true);
    expect(c.mode.kind).toBe('browse');
    expect(events).toEqual(['placed:woodenHouse']);
  });

  it('refuses to build on a bad spot or without materials', () => {
    const { c, inv, events, state } = setup();
    c.open();
    c.choose('woodenHouse', FARM.x, FARM.z);
    expect(c.confirm()).toBeNull();
    expect(events.at(-1)).toBe('denied:Build inside a building plot');
    c.setCursor(18, -11.5);
    for (let i = 0; i < inv.slots.length; i++)
      if (inv.slots[i]?.item === 'stone') inv.slots[i] = null;
    c.recheck();
    expect(c.confirm()).toBeNull();
    expect(events.at(-1)).toBe('denied:Need 12 more stone');
    expect(state.structures.size).toBe(0);
  });

  it('chains fences: each one starts where the last ended', () => {
    const { c, state } = setup();
    c.open();
    c.choose('fence', 12, -10);
    c.confirm();
    expect(c.placing).not.toBeNull();
    expect(c.placing!.x).toBe(14);
    c.confirm();
    c.rotate(-1); // 45° on the grid
    c.rotate(-1); // 90°: heading south
    expect(c.placing!.rot).toBeCloseTo(Math.PI * 1.5, 6);
    c.setCursor(15, -9);
    expect(c.placing!.check.ok).toBe(true);
    c.confirm();
    const xs = [...state.structures.values()].map((s) => [s.x, s.z]);
    expect(xs).toEqual([
      [12, -10],
      [14, -10],
      [15, -9],
    ]);
  });

  it('rotates in steps that follow the grid setting', () => {
    const { c } = setup();
    c.open();
    c.choose('bench', 18, -11);
    c.rotate(1);
    expect(c.placing!.rot).toBeCloseTo(Math.PI / 4, 6);
    expect(c.cycleSnap()).toBe('0.5');
    expect(c.cycleSnap()).toBe('free');
    c.rotate(1);
    expect(c.placing!.rot).toBeCloseTo(Math.PI / 4 + Math.PI / 12, 6);
    c.setCursor(18.37, -11.21);
    expect(c.placing!.x).toBe(18.37);
    // Back on the grid, the angle snaps to 45° steps again.
    c.cycleSnap();
    expect(c.placing!.rot).toBeCloseTo(Math.PI / 4, 6);
  });

  it('selects, moves (free), turns in place and takes down with a refund', () => {
    const { c, inv, state, cols, events } = setup();
    c.open();
    c.choose('chickenCoop', 20, -12);
    const s = c.confirm()!;
    const wood = countItem(inv, 'wood');
    c.select(s.id);
    expect(c.selected).toBe(s);
    c.startMove(s.id);
    expect(cols.off.has(s.id)).toBe(true);
    c.setCursor(24.2, -12.3);
    c.confirm();
    expect(c.mode).toEqual({ kind: 'selected', id: s.id });
    // 2.8 × 2.2 m: its edges land on whole metres.
    expect([s.x, s.z]).toEqual([24.4, -11.9]);
    expect(cols.off.has(s.id)).toBe(false);
    expect(countItem(inv, 'wood')).toBe(wood);
    c.rotate(1);
    expect(s.rot).toBeCloseTo(Math.PI / 4, 6);
    expect(c.remove(s.id)).toBe(true);
    expect(state.structures.size).toBe(0);
    expect(cols.live.size).toBe(0);
    expect(countItem(inv, 'wood')).toBe(wood + 14);
    expect(c.mode.kind).toBe('browse');
    expect(events).toEqual([
      'placed:chickenCoop',
      'moved:chickenCoop',
      'rotated:chickenCoop',
      'removed:chickenCoop',
    ]);
  });

  it('puts a moved structure back if the move is cancelled', () => {
    const { c, cols } = setup();
    c.open();
    c.choose('bench', 18, -11);
    const s = c.confirm()!;
    const at = [s.x, s.z];
    c.cancel();
    c.startMove(s.id);
    c.setCursor(25, -12);
    c.cancel();
    expect([s.x, s.z]).toEqual(at);
    expect(cols.off.size).toBe(0);
    expect(c.mode).toEqual({ kind: 'selected', id: s.id });
    c.cancel();
    c.cancel();
    expect(c.mode.kind).toBe('off');
  });

  it('won’t take down a chest with things in it', () => {
    const { c, state, events } = setup();
    c.open();
    c.choose('storageChest', 18, -11);
    const s = c.confirm()!;
    addItem(state.chests.get(s.id)!, 'stone', 3);
    expect(c.remove(s.id)).toBe(false);
    expect(events.at(-1)).toBe('denied:Empty the chest first');
    state.chests.get(s.id)!.slots[0] = null;
    expect(c.remove(s.id)).toBe(true);
  });
});

describe('structures and chests', () => {
  it('finds the structure under a point, preferring the smallest', () => {
    const st = createBuildingState();
    const house = placeStructure(st, 'woodenHouse', 18, -11.5, 0);
    expect(structureAt(st, 18, -11.5)).toBe(house);
    const chest = placeStructure(st, 'storageChest', 21, -9, 0);
    expect(structureAt(st, 21.2, -9)).toBe(chest);
    expect(structureAt(st, 28, -15)).toBeNull();
  });

  it('chests hold 18 slots and move stacks both ways (tools stay in the bag)', () => {
    const st = createBuildingState();
    const s = placeStructure(st, 'storageChest', 18, -11, 0);
    const chest = st.chests.get(s.id)!;
    expect(chest.slots).toHaveLength(CHEST_SLOTS);
    const bag = richBag();
    const woodSlot = bag.slots.findIndex((x) => x?.item === 'wood');
    expect(transferSlot(bag, chest, woodSlot)).toBe(99);
    expect(countItem(chest, 'wood')).toBe(99);
    transferAll(bag, chest, true);
    expect(countItem(chest, 'hammer')).toBe(0);
    expect(countItem(bag, 'hammer')).toBe(1);
    expect(countItem(bag, 'stone')).toBe(0);
    transferAll(chest, bag, false);
    expect(chest.slots.every((x) => !x)).toBe(true);
    expect(countItem(bag, 'wood')).toBe(99);
    expect(removeStructure(st, s.id)).toBe(s);
  });

  it('saves and restores structures, chest contents and the grid choice', () => {
    const st = createBuildingState();
    placeStructure(st, 'fence', 12, -10, Math.PI / 2);
    const chest = placeStructure(st, 'storageChest', 18, -11, 0);
    addItem(st.chests.get(chest.id)!, 'carrot', 7);
    st.snap = 'free';
    const json = JSON.parse(JSON.stringify(serializeBuilding(st))) as unknown;
    const back = deserializeBuilding(json);
    for (const [id, s] of st.structures) {
      const b = back.structures.get(id)!;
      expect([b.type, b.x, b.z]).toEqual([s.type, s.x, s.z]);
      expect(b.rot).toBeCloseTo(s.rot, 4);
    }
    expect(countItem(back.chests.get(chest.id)!, 'carrot')).toBe(7);
    expect(back.snap).toBe('free');
    expect(back.nextId).toBe(3);
    const next: PlacedStructure = placeStructure(back, 'bench', 20, -12, 0);
    expect(next.id).toBe(3);
  });

  it('tolerates damaged saves', () => {
    const st = deserializeBuilding({
      structures: [
        [1, 'fence', 1, 2, 0],
        [1, 'fence', 3, 4, 0],
        [2, 'rocketShip', 0, 0, 0],
        [3, 'bench', 'x', 0, 0],
        [4, 'storageChest', 5, 6, 7],
      ],
      chests: [
        [
          4,
          [
            { item: 'wood', qty: 5 },
            { item: 'nope', qty: 1 },
          ],
        ],
      ],
      snap: 'diagonal',
    });
    expect([...st.structures.keys()]).toEqual([1, 4]);
    expect(st.structures.get(4)!.rot).toBeCloseTo(7 - Math.PI * 2, 6);
    expect(countItem(st.chests.get(4)!, 'wood')).toBe(5);
    expect(st.snap).toBe('1');
    expect(deserializeBuilding(null).structures.size).toBe(0);
    expect(deserializeBuilding('junk').structures.size).toBe(0);
  });
});
