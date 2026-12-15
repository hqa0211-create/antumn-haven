import { QUALITY_LEVELS, type QualitySetting } from '../render/quality';

/** Player preferences (kept separate from game saves). */
export interface Settings {
  quality: QualitySetting;
  showStats: boolean;
  /** Sound effects and ambience. */
  sound: boolean;
  music: boolean;
  /** 0..1 */
  soundVolume: number;
  musicVolume: number;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto',
  showStats: false,
  sound: true,
  music: true,
  soundVolume: 0.8,
  musicVolume: 0.6,
};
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
    const music = typeof data.music === 'boolean' ? data.music : DEFAULT_SETTINGS.music;
    const vol = (v: unknown, d: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, 0), 1) : d;
    return {
      quality,
      showStats,
      sound,
      music,
      soundVolume: vol(data.soundVolume, DEFAULT_SETTINGS.soundVolume),
      musicVolume: vol(data.musicVolume, DEFAULT_SETTINGS.musicVolume),
    };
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
