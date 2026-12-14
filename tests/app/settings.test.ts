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
    saveSettings({ quality: 'balanced', showStats: true, sound: false }, storage);
    expect(loadSettings(storage)).toEqual({ quality: 'balanced', showStats: true, sound: false });
  });
});
