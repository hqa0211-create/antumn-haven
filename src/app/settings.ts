import { QUALITY_LEVELS, type QualitySetting } from '../render/quality';

/** Player preferences (kept separate from game saves). */
export interface Settings {
  quality: QualitySetting;
  showStats: boolean;
  sound: boolean;
}

export const DEFAULT_SETTINGS: Settings = { quality: 'auto', showStats: false, sound: true };
const KEY = 'autumn-haven:settings';

export function parseSettings(raw: string | null): Settings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof Settings, unknown>>;
    const quality =
      data.quality === 'auto' || QUALITY_LEVELS.includes(data.quality as never)
        ? (data.quality as QualitySetting)
        : DEFAULT_SETTINGS.quality;
    const showStats =
      typeof data.showStats === 'boolean' ? data.showStats : DEFAULT_SETTINGS.showStats;
    const sound = typeof data.sound === 'boolean' ? data.sound : DEFAULT_SETTINGS.sound;
    return { quality, showStats, sound };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function loadSettings(
  storage: Pick<Storage, 'getItem'> | undefined = safeStorage(),
): Settings {
  return parseSettings(storage?.getItem(KEY) ?? null);
}

export function saveSettings(
  s: Settings,
  storage: Pick<Storage, 'setItem'> | undefined = safeStorage(),
): void {
  try {
    storage?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode / quota: settings just won't persist */
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
