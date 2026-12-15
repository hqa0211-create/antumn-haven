// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { localStorageBackend, memoryBackend, openIndexedDbBackend } from '@/save/backends';
import { SaveManager } from '@/save/SaveManager';
import { migrateSave, SAVE_VERSION, type SaveData } from '@/save/schema';

const sample = (wood: number): SaveData => ({
  version: SAVE_VERSION,
  savedAt: 1,
  playTime: 12.5,
  player: { x: 3, z: 4, yaw: 1 },
  inventory: [{ item: 'wood', qty: wood }, null],
  gathering: [['t1_1', 0, 5]],
  farm: null,
  selectedSeed: null,
  fishing: null,
  buildings: null,
  clock: null,
  animals: null,
  progression: null,
  selectedSlot: null,
});

describe('save schema', () => {
  it('classifies stored data', () => {
    expect(migrateSave(undefined).kind).toBe('empty');
    expect(migrateSave('junk').kind).toBe('invalid');
    expect(migrateSave({ version: 0 }).kind).toBe('invalid');
    expect(migrateSave({ version: SAVE_VERSION + 1 })).toEqual({
      kind: 'newer',
      version: SAVE_VERSION + 1,
    });
  });

  it('fills in missing fields safely', () => {
    const r = migrateSave({ version: SAVE_VERSION, playTime: -4 });
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') {
      expect(r.data.playTime).toBe(0);
      expect(r.data.inventory).toEqual([]);
      expect(Number.isNaN(r.data.player.x)).toBe(true);
    }
  });
});

describe('save migrations', () => {
  it('v1 saves gain the farming kit and keep their progress', () => {
    const v1 = {
      version: 1,
      savedAt: 5,
      playTime: 99,
      player: { x: 1, z: 2, yaw: 0 },
      inventory: [{ item: 'axe', qty: 1 }, null, { item: 'wood', qty: 7 }],
      gathering: [['t1_1', 0, 5]],
    };
    const r = migrateSave(v1);
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.data.version).toBe(SAVE_VERSION);
    expect(r.data.playTime).toBe(99);
    expect(r.data.gathering).toEqual(v1.gathering);
    expect(r.data.farm).toBeNull();
    const items = r.data.inventory.filter(Boolean).map((s) => s!.item);
    expect(items).toEqual(
      expect.arrayContaining([
        'axe',
        'wood',
        'hoe',
        'wateringCan',
        'carrotSeeds',
        'fishingRod',
        'hammer',
      ]),
    );
    expect(r.data.inventory[2]).toEqual({ item: 'wood', qty: 7 });
  });

  it('v2 saves gain a fishing rod (once) and keep their farm', () => {
    const farm = { plots: [[3, 10, 'carrot', 5, 0]], water: 4, lastTick: 50 };
    const v2 = {
      version: 2,
      savedAt: 5,
      playTime: 120,
      player: { x: 1, z: 2, yaw: 0 },
      inventory: [{ item: 'hoe', qty: 1 }],
      gathering: [],
      farm,
      selectedSeed: 'corn',
    };
    const r = migrateSave(v2);
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.data.farm).toEqual(farm);
    expect(r.data.selectedSeed).toBe('corn');
    expect(r.data.fishing).toBeNull();
    const rods = r.data.inventory.filter((s) => s?.item === 'fishingRod');
    expect(rods).toHaveLength(1);
  });

  it('v3 saves gain a hammer (once) and keep their journal', () => {
    const fishing = { journal: [['perch', 2, 21]] };
    const v3 = {
      version: 3,
      savedAt: 5,
      playTime: 300,
      player: { x: 1, z: 2, yaw: 0 },
      inventory: [
        { item: 'hammer', qty: 1 },
        { item: 'wood', qty: 40 },
      ],
      gathering: [],
      farm: null,
      selectedSeed: null,
      fishing,
    };
    const r = migrateSave(v3);
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.data.fishing).toEqual(fishing);
    expect(r.data.buildings).toBeNull();
    expect(r.data.inventory.filter((s) => s?.item === 'hammer')).toHaveLength(1);
    expect(r.data.inventory[1]).toEqual({ item: 'wood', qty: 40 });
    const fresh = migrateSave({ ...v3, inventory: [] });
    if (fresh.kind !== 'ok') throw new Error('migration failed');
    expect(fresh.data.inventory.filter((s) => s?.item === 'hammer')).toHaveLength(1);
  });
});

describe('SaveManager', () => {
  it('saves and loads through IndexedDB', async () => {
    const mgr = new SaveManager(await openIndexedDbBackend());
    await mgr.clear();
    expect((await mgr.load()).kind).toBe('empty');
    await mgr.save(sample(7));
    await mgr.save(sample(9));
    const r = await mgr.load();
    expect(r.kind === 'ok' && r.data.inventory[0]).toEqual({ item: 'wood', qty: 9 });
    // A fresh connection sees the same data.
    const again = await new SaveManager(await openIndexedDbBackend()).load();
    expect(again.kind === 'ok' && again.data.playTime).toBe(12.5);
  });

  it('falls back to the backup when the main save is corrupt', async () => {
    const backend = memoryBackend();
    const mgr = new SaveManager(backend);
    await mgr.save(sample(3));
    await mgr.save(sample(4));
    await backend.set('slot-1', 'corrupted');
    const r = await mgr.load();
    expect(r.kind === 'ok' && r.data.inventory[0]).toEqual({ item: 'wood', qty: 3 });
  });

  it('never overwrites a save from a newer game version', async () => {
    const backend = memoryBackend();
    await backend.set('slot-1', { version: SAVE_VERSION + 5, secret: true });
    const mgr = new SaveManager(backend);
    expect((await mgr.load()).kind).toBe('newer');
    expect(mgr.canSave).toBe(false);
    await mgr.save(sample(1));
    expect(await backend.get('slot-1')).toEqual({ version: SAVE_VERSION + 5, secret: true });
  });

  it('works with localStorage too', async () => {
    const mgr = new SaveManager(localStorageBackend());
    await mgr.save(sample(5));
    const r = await mgr.load();
    expect(r.kind === 'ok' && r.data.inventory[0]).toEqual({ item: 'wood', qty: 5 });
    await mgr.clear();
    expect((await mgr.load()).kind).toBe('empty');
  });
});
