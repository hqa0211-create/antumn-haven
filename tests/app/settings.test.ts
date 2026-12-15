import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, parseSettings, saveSettings } from '@/app/settings';

describe('settings', () => {
  it('falls back to defaults for missing or corrupt data', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{oops')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"quality":"ultra","showStats":"yes"}')).toEqual(DEFAULT_SETTINGS);
  });

  it('round-trips through storage', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    const custom = {
      quality: 'balanced',
      showStats: true,
      sound: false,
      music: false,
      soundVolume: 0.4,
      musicVolume: 0.25,
    } as const;
    saveSettings(custom, storage);
    expect(loadSettings(storage)).toEqual(custom);
  });

  it('clamps volumes and keeps older settings files working', () => {
    const s = parseSettings('{"quality":"performance","sound":true,"musicVolume":7}');
    expect(s.quality).toBe('performance');
    expect(s.music).toBe(true);
    expect(s.musicVolume).toBe(1);
    expect(s.soundVolume).toBe(DEFAULT_SETTINGS.soundVolume);
  });
});
