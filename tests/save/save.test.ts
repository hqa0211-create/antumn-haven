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
    const r = migrateSave({ version: 1, playTime: -4 });
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') {
      expect(r.data.playTime).toBe(0);
      expect(r.data.inventory).toEqual([]);
      expect(Number.isNaN(r.data.player.x)).toBe(true);
    }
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
