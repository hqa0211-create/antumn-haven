import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/rng';
import { FIGHT, FISH, FISH_IDS, type FishId, MAX_STRAIN } from '@/data/fish';
import { ITEMS } from '@/data/items';
import { deserializeFishing, serializeFishing } from '@/gameplay/fishing/fishing.save';
import { createFishingState } from '@/gameplay/fishing/fishing.state';
import {
  advanceMeter,
  createMeter,
  FIGHT_PATIENCE,
  hasEscaped,
  isLanded,
  markerAt,
  pickFish,
  pull,
  recordCatch,
  rollSize,
  speciesIn,
  zoneCenter,
} from '@/gameplay/fishing/fishing.system';
import { FishingController } from '@/gameplay/fishing/FishingController';
import { findCast, waterAt } from '@/gameplay/fishing/waters';
import { createInventory } from '@/gameplay/inventory/inventory.state';
import { addItem, countItem } from '@/gameplay/inventory/inventory.system';
import { DOCK, FARM, GLADE_POND, LAKE, RIVER_FISHING_SPOTS } from '@/world/layout/valley';
import { computeTerrainHeight } from '@/world/terrain/heightfield';

const height = computeTerrainHeight;
const spot = RIVER_FISHING_SPOTS[1]!;

describe('fishing data', () => {
  it('has at least 6 species with every rarity, in the lake and the river', () => {
    expect(FISH_IDS.length).toBeGreaterThanOrEqual(6);
    const rarities = new Set(FISH_IDS.map((id) => FISH[id].rarity));
    expect([...rarities].sort()).toEqual(['common', 'legendary', 'rare', 'uncommon']);
    expect(FISH_IDS.some((id) => FISH[id].habitat === 'river')).toBe(true);
    expect(FISH_IDS.some((id) => FISH[id].habitat === 'lake')).toBe(true);
    for (const id of FISH_IDS) {
      expect(ITEMS[id].category).toBe('fish');
      expect(FISH[id].size[0]).toBeLessThan(FISH[id].size[1]);
    }
  });
});

describe('waters', () => {
  it('knows the lake, deep water, river spots and dry land', () => {
    const lake = waterAt(LAKE.x, LAKE.z, height);
    expect(lake?.body).toBe('lake');
    expect(lake?.deep).toBe(true);
    const river = waterAt(spot.x, spot.z, height);
    expect(river?.body).toBe('river');
    expect(river?.spot?.id).toBe(spot.id);
    expect(waterAt(FARM.x, FARM.z, height)).toBeNull();
    expect(waterAt(GLADE_POND.x, GLADE_POND.z, height)).toBeNull();
  });

  it('casts from a river spot bank and from the dock, not from the farm', () => {
    const fromBank = findCast(spot.bankX, spot.bankZ, spot.facing, height);
    expect(fromBank.ok && fromBank.target.water.body).toBe('river');
    const dockEnd = { x: DOCK.x, z: DOCK.z + DOCK.length / 2 - 0.5 };
    const fromDock = findCast(dockEnd.x, dockEnd.z, 0, height);
    expect(fromDock.ok && fromDock.target.water.body).toBe('lake');
    expect(findCast(FARM.x, FARM.z, 0, height)).toEqual({ ok: false, reason: 'no-water' });
  });

  it('only lets the river be fished at its spots', () => {
    // Midway between two spots, on the bank, facing the river.
    const a = RIVER_FISHING_SPOTS[0]!;
    const b = RIVER_FISHING_SPOTS[1]!;
    const off = { x: (a.bankX + b.bankX) / 2, z: (a.bankZ + b.bankZ) / 2 };
    const r = findCast(off.x, off.z, (a.facing + b.facing) / 2, height);
    expect(r).toEqual({ ok: false, reason: 'not-a-spot' });
  });
});

describe('fish selection', () => {
  const rng = createRng(7);
  const lake = waterAt(LAKE.x + LAKE.rx * 0.78, LAKE.z, height)!;
  const deep = waterAt(LAKE.x, LAKE.z, height)!;
  const river = waterAt(spot.x, spot.z, height)!;

  it('keeps fish in their habitats', () => {
    expect(lake.deep).toBe(false);
    expect(speciesIn(lake)).not.toContain('goldenKoi');
    expect(speciesIn(deep)).toContain('goldenKoi');
    expect(speciesIn(river).every((id) => FISH[id].habitat === 'river')).toBe(true);
  });

  it('makes common fish common and legendary fish rare', () => {
    const counts = new Map<FishId, number>();
    for (let i = 0; i < 6000; i++) {
      const f = pickFish(deep, rng);
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    const perch = counts.get('perch') ?? 0;
    const koi = counts.get('goldenKoi') ?? 0;
    expect(koi).toBeGreaterThan(0);
    expect(perch).toBeGreaterThan(koi * 5);
  });

  it('rolls sizes inside the species range', () => {
    for (let i = 0; i < 200; i++) {
      const s = rollSize('pike', rng);
      expect(s).toBeGreaterThanOrEqual(FISH.pike.size[0]);
      expect(s).toBeLessThanOrEqual(FISH.pike.size[1]);
    }
  });
});

describe('catch meter', () => {
  const rng = createRng(3);

  it('sweeps the marker back and forth', () => {
    const m = createMeter('perch', rng);
    m.t = 0.5 / m.speed;
    expect(markerAt(m)).toBeCloseTo(0.5);
    m.t = 1.5 / m.speed;
    expect(markerAt(m)).toBeCloseTo(0.5);
    m.t = 1 / m.speed;
    expect(markerAt(m)).toBeCloseTo(1);
  });

  /** Moves the meter's clock until the marker sits in the middle of the zone. */
  const aim = (m: ReturnType<typeof createMeter>, inside: boolean) => {
    for (let i = 0; i < 20000; i++) {
      const off = Math.abs(markerAt(m) - zoneCenter(m));
      if (inside ? off < m.width * 0.1 : off > m.width) return;
      advanceMeter(m, 0.001);
    }
    throw new Error('never aligned');
  };

  it('lands a fish with enough good pulls', () => {
    const m = createMeter('perch', rng);
    expect(m.pulls).toBe(FIGHT.common.pulls);
    for (let i = 0; i < m.pulls; i++) {
      aim(m, true);
      expect(pull(m, rng)).toBe('perfect');
    }
    expect(isLanded(m)).toBe(true);
    expect(hasEscaped(m)).toBe(false);
  });

  it('loses the fish after too many misses or too long without a pull', () => {
    const m = createMeter('pike', rng);
    for (let i = 0; i < MAX_STRAIN; i++) {
      aim(m, false);
      expect(pull(m, rng)).toBe('miss');
    }
    expect(hasEscaped(m)).toBe(true);
    const slack = createMeter('perch', rng);
    advanceMeter(slack, FIGHT_PATIENCE + 0.1);
    expect(hasEscaped(slack)).toBe(true);
  });

  it('makes rarer fish harder', () => {
    const c = createMeter('perch', rng);
    const l = createMeter('goldenKoi', rng);
    expect(l.pulls).toBeGreaterThan(c.pulls);
    expect(l.width).toBeLessThan(c.width);
    expect(l.speed).toBeGreaterThan(c.speed);
  });
});

describe('journal and saves', () => {
  it('records new species and personal bests', () => {
    const s = createFishingState();
    expect(recordCatch(s, 'perch', 20)).toMatchObject({ isNew: true, isBest: false, caught: 1 });
    expect(recordCatch(s, 'perch', 18)).toMatchObject({ isNew: false, isBest: false, best: 20 });
    expect(recordCatch(s, 'perch', 29)).toMatchObject({ isBest: true, best: 29, caught: 3 });
  });

  it('round-trips and ignores bad entries', () => {
    const s = createFishingState();
    recordCatch(s, 'salmon', 70);
    recordCatch(s, 'chub', 25);
    const back = deserializeFishing(JSON.parse(JSON.stringify(serializeFishing(s))));
    expect([...back.journal]).toEqual([...s.journal]);
    const bad = deserializeFishing({ journal: [['shark', 1, 300], ['perch', 0, 10], 'x'] });
    expect(bad.journal.size).toBe(0);
    expect(deserializeFishing(null).journal.size).toBe(0);
  });
});

describe('FishingController', () => {
  const setup = (seed = 11, withRod = true) => {
    const actor = {
      x: spot.bankX,
      z: spot.bankZ,
      yaw: spot.facing,
      faceToward(x: number, z: number) {
        this.yaw = Math.atan2(x - this.x, z - this.z);
      },
    };
    const inv = createInventory();
    if (withRod) addItem(inv, 'fishingRod', 1);
    const log: string[] = [];
    const c = new FishingController(
      createFishingState(),
      inv,
      actor,
      height,
      {
        onCast: () => log.push('cast'),
        onLand: () => log.push('land'),
        onNibble: () => log.push('nibble'),
        onBite: () => log.push('bite'),
        onMissedBite: () => log.push('missed'),
        onHook: () => log.push('hook'),
        onPull: (r) => log.push(r),
        onEscape: (_t, r) => log.push(`escape:${r}`),
        onCatch: () => log.push('catch'),
        onReelIn: (_t, early) => log.push(early ? 'reelIn:early' : 'reelIn'),
        onDenied: (m) => log.push(`deny:${m}`),
      },
      createRng(seed),
    );
    return { c, inv, actor, log };
  };
  const still = { steering: false, walking: false };
  const run = (c: FishingController, seconds: number, until?: () => boolean) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      c.step(1 / 60, still);
      if (until?.()) return;
    }
  };

  it('casts, waits for a bite, hooks, fights and lands a fish', () => {
    const { c, inv, log } = setup();
    run(c, 0.2);
    expect(c.ready).toBe(true);
    c.press();
    run(c, 1, () => c.phase.kind === 'waiting');
    expect(log.slice(0, 2)).toEqual(['cast', 'land']);
    run(c, 10, () => c.phase.kind === 'bite');
    expect(c.phase.kind).toBe('bite');
    c.press();
    c.step(1 / 60, still);
    expect(c.phase.kind).toBe('reeling');
    // Tap whenever the marker is in the middle of the zone.
    for (let i = 0; i < 20000 && c.phase.kind === 'reeling'; i++) {
      const m = c.phase.meter;
      if (Math.abs(markerAt(m) - zoneCenter(m)) < m.width * 0.12) c.press();
      c.step(1 / 240, still);
    }
    expect(c.phase.kind).toBe('landing');
    expect(log).toContain('catch');
    const fish = c.phase.kind === 'landing' ? c.phase.result.fish : 'perch';
    expect(FISH[fish].habitat).toBe('river');
    expect(countItem(inv, fish)).toBe(1);
    expect(c.state.journal.get(fish)?.caught).toBe(1);
    run(c, 2, () => c.phase.kind === 'idle');
    expect(c.phase.kind).toBe('idle');
  });

  it('keeps the line out after a missed bite, reels in early on a press', () => {
    const { c, log } = setup(5);
    run(c, 0.2);
    c.press();
    run(c, 12, () => log.includes('missed'));
    expect(log).toContain('bite');
    expect(c.phase.kind).toBe('waiting');
    c.press();
    c.step(1 / 60, still);
    expect(c.phase.kind).toBe('reelIn');
  });

  it('reels in when the player walks away', () => {
    const { c } = setup();
    run(c, 0.2);
    c.press();
    run(c, 1, () => c.phase.kind === 'waiting');
    c.step(1 / 60, { steering: true, walking: false });
    expect(c.phase.kind).toBe('reelIn');
  });

  it('lets the fish escape when every pull misses', () => {
    const { c, log } = setup(9);
    run(c, 0.2);
    c.press();
    run(c, 12, () => c.phase.kind === 'bite');
    c.press();
    c.step(1 / 60, still);
    for (let i = 0; i < 20000 && c.phase.kind === 'reeling'; i++) {
      const m = c.phase.meter;
      if (Math.abs(markerAt(m) - zoneCenter(m)) > m.width) c.press();
      c.step(1 / 240, still);
    }
    expect(log).toContain('escape:strain');
    expect(c.phase.kind).toBe('idle');
  });

  it('explains why it cannot cast', () => {
    const noRod = setup(1, false);
    run(noRod.c, 0.2);
    noRod.c.press();
    noRod.c.step(1 / 60, still);
    expect(noRod.log).toContain('deny:You need a fishing rod');
    const dry = setup();
    dry.actor.x = FARM.x;
    dry.actor.z = FARM.z;
    run(dry.c, 0.2);
    dry.c.press();
    dry.c.step(1 / 60, still);
    expect(dry.log.some((l) => l.startsWith('deny:Face the lake'))).toBe(true);
  });

  it('walks to a tapped point on the water, then casts there', () => {
    const { c, log } = setup();
    c.setAutoCast({ x: spot.x, z: spot.z });
    c.step(1 / 60, { steering: false, walking: true });
    expect(c.phase.kind).toBe('idle');
    c.step(1 / 60, still);
    expect(c.phase.kind).toBe('casting');
    expect(log).toEqual(['cast']);
  });
});
