import { describe, expect, it } from 'vitest';
import { CROP_IDS, CROPS, WATER_SECONDS, WATERING_CAN_CAPACITY } from '@/data/crops';
import { ITEMS } from '@/data/items';
import { deserializeFarm, serializeFarm } from '@/gameplay/farming/farming.save';
import { createFarmState } from '@/gameplay/farming/farming.state';
import {
  actionForTile,
  advance,
  cropStage,
  harvest,
  isMature,
  plant,
  till,
  water,
} from '@/gameplay/farming/farming.system';
import { FARM_TIMING, FarmingController } from '@/gameplay/farming/FarmingController';
import { createFarmland, tileAt, tileCenter } from '@/gameplay/farming/farmland';
import type { GatheringActor } from '@/gameplay/gathering/GatheringController';
import { createInventory } from '@/gameplay/inventory/inventory.state';
import { addItem, countItem } from '@/gameplay/inventory/inventory.system';
import { FARM, SCARECROW } from '@/world/layout/valley';

const land = createFarmland();
const someTile = [...land.usable][20]!;

describe('farmland', () => {
  it('lies inside the fence, clear of the scarecrow, with round-trip tile lookup', () => {
    expect(land.usable.size).toBeGreaterThan(100);
    for (const t of land.usable) {
      const c = tileCenter(land, t);
      expect(Math.abs(c.x - FARM.x)).toBeLessThan(FARM.width / 2 - 0.5);
      expect(Math.abs(c.z - FARM.z)).toBeLessThan(FARM.depth / 2 - 0.5);
      expect(Math.hypot(c.x - SCARECROW.x, c.z - SCARECROW.z)).toBeGreaterThan(1);
      expect(tileAt(land, c.x + 0.3, c.z - 0.3)).toBe(t);
    }
    expect(tileAt(land, SCARECROW.x, SCARECROW.z)).toBe(-1);
    expect(tileAt(land, 0, 0)).toBe(-1);
  });
});

describe('crop data', () => {
  it('defines all six crops with seed and produce items', () => {
    expect(CROP_IDS.sort()).toEqual(['carrot', 'corn', 'potato', 'pumpkin', 'strawberry', 'wheat']);
    for (const c of CROP_IDS) {
      expect(ITEMS[CROPS[c].seed].category).toBe('seed');
      expect(ITEMS[CROPS[c].produce].category).toBe('crop');
    }
  });
});

describe('farming rules', () => {
  it('till → plant → water → grow through stages → harvest', () => {
    const s = createFarmState(WATERING_CAN_CAPACITY);
    expect(actionForTile(s, someTile, 0, true)).toBe('till');
    expect(plant(s, someTile, 'carrot')).toBe(false); // not tilled yet
    expect(till(s, someTile, 0)).toBe(true);
    expect(actionForTile(s, someTile, 0, true)).toBe('plant');
    expect(actionForTile(s, someTile, 0, false)).toBe('water');
    expect(plant(s, someTile, 'carrot')).toBe(true);
    expect(actionForTile(s, someTile, 0, true)).toBe('water');

    // Dry soil: no growth.
    advance(s, 100);
    const crop = s.plots.get(someTile)!.crop!;
    expect(crop.growth).toBe(0);

    expect(water(s, someTile, 100)).toBe(true);
    expect(s.water).toBe(WATERING_CAN_CAPACITY - 1);
    expect(actionForTile(s, someTile, 100, true)).toBeNull(); // growing, watered
    const stages: number[] = [];
    for (let t = 110; t <= 100 + CROPS.carrot.growSeconds; t += 10) {
      advance(s, t);
      stages.push(cropStage(crop));
    }
    expect([...new Set(stages)]).toEqual([0, 1, 2, 3]);
    expect(isMature(crop)).toBe(true);
    expect(actionForTile(s, someTile, 400, true)).toBe('harvest');

    const res = harvest(s, someTile, 7)!;
    expect(res.crop).toBe('carrot');
    expect(res.drops.find((d) => d.item === 'carrot')!.qty).toBeGreaterThanOrEqual(1);
    expect(s.plots.get(someTile)!.crop).toBeNull(); // single harvest
    expect(s.plots.has(someTile)).toBe(true); // soil stays tilled
  });

  it('growth stops when the soil dries out', () => {
    const s = createFarmState(5);
    till(s, someTile, 0);
    plant(s, someTile, 'pumpkin');
    water(s, someTile, 0);
    advance(s, WATER_SECONDS + 500);
    expect(s.plots.get(someTile)!.crop!.growth).toBe(WATER_SECONDS);
    expect(actionForTile(s, someTile, WATER_SECONDS + 500, true)).toBe('water');
  });

  it('strawberries fruit again after harvest', () => {
    const s = createFarmState(5);
    till(s, someTile, 0);
    plant(s, someTile, 'strawberry');
    s.plots.get(someTile)!.crop!.growth = CROPS.strawberry.growSeconds;
    const res = harvest(s, someTile, 1)!;
    expect(res.regrows).toBe(true);
    const crop = s.plots.get(someTile)!.crop!;
    expect(cropStage(crop)).toBe(2);
    expect(crop.harvests).toBe(1);
  });

  it('an empty can cannot water', () => {
    const s = createFarmState(0);
    till(s, someTile, 0);
    expect(water(s, someTile, 0)).toBe(false);
  });

  it('round-trips through the save format, dropping bad tiles', () => {
    const s = createFarmState(7, 42);
    till(s, someTile, 0);
    plant(s, someTile, 'corn');
    water(s, someTile, 10);
    s.plots.get(someTile)!.crop!.growth = 33;
    const json = JSON.parse(
      JSON.stringify({
        ...serializeFarm(s),
        plots: [
          ...serializeFarm(s).plots,
          [99999, 0, 'corn', 1, 0],
          [someTile + 1, 0, 'tulip', 5, 0],
        ],
      }),
    ) as unknown;
    const back = deserializeFarm(json, land, 0);
    expect(back.water).toBe(6);
    expect(back.lastTick).toBe(42);
    expect(back.plots.get(someTile)).toEqual(s.plots.get(someTile));
    expect(back.plots.has(99999)).toBe(false);
    expect(back.plots.get(someTile + 1)?.crop ?? null).toBeNull();
    expect(deserializeFarm(undefined, land, 5).plots.size).toBe(0);
  });
});

describe('FarmingController', () => {
  function setup() {
    const inv = createInventory();
    for (const i of ['hoe', 'wateringCan'] as const) addItem(inv, i, 1);
    addItem(inv, 'carrotSeeds', 3);
    const c = tileCenter(land, someTile);
    // Stand one tile south of the plot, facing north (−z).
    const actor: GatheringActor = { x: c.x, z: c.z + 1, yaw: Math.PI, faceToward() {} };
    const events: string[] = [];
    const ctl = new FarmingController(
      land,
      createFarmState(WATERING_CAN_CAPACITY),
      inv,
      actor,
      () => false,
      {
        onAction: (k) => events.push(k),
        onDenied: (m) => events.push(`deny:${m}`),
      },
    );
    return { ctl, inv, events };
  }
  const run = (ctl: FarmingController, seconds: number, held: boolean, t0 = 0) => {
    for (let t = 0; t < seconds; t += 1 / 60) ctl.step(1 / 60, t0 + t, { held });
  };

  it('holding the button tills, plants and waters the plot ahead', () => {
    const { ctl, inv, events } = setup();
    run(ctl, 0.2, false);
    expect(ctl.target?.tile).toBe(someTile);
    expect(ctl.target?.action).toBe('till');
    run(
      ctl,
      FARM_TIMING.till.duration + FARM_TIMING.plant.duration + FARM_TIMING.water.duration + 0.5,
      true,
      1,
    );
    expect(events).toEqual(['till', 'plant', 'water']);
    expect(countItem(inv, 'carrotSeeds')).toBe(2);
    expect(ctl.state.water).toBe(WATERING_CAN_CAPACITY - 1);
    expect(ctl.target?.action).toBeNull(); // planted and watered: nothing to do
  });

  it('the water button waters instead of planting', () => {
    const { ctl, events } = setup();
    till(ctl.state, someTile, 0);
    run(ctl, 0.2, false);
    expect(ctl.target?.action).toBe('plant');
    ctl.pressWater();
    run(ctl, 1, false, 1);
    expect(events).toEqual(['water']);
  });

  it('explains why an action is blocked', () => {
    const { ctl, events } = setup();
    ctl.state.water = 0;
    till(ctl.state, someTile, 0);
    plant(ctl.state, someTile, 'carrot');
    run(ctl, 0.2, false);
    ctl.press();
    run(ctl, 0.1, false, 1);
    expect(events[0]).toMatch(/^deny:The watering can is empty/);
  });

  it('harvests a ripe crop into the inventory', () => {
    const { ctl, inv } = setup();
    till(ctl.state, someTile, 0);
    plant(ctl.state, someTile, 'potato');
    ctl.state.plots.get(someTile)!.crop!.growth = CROPS.potato.growSeconds;
    run(ctl, 0.2, false);
    expect(ctl.target?.action).toBe('harvest');
    ctl.press();
    run(ctl, 1, false, 1);
    expect(countItem(inv, 'potato')).toBeGreaterThanOrEqual(2);
  });
});
