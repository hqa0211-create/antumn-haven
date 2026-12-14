import type { GatheringSave } from '../gameplay/gathering/gathering.save';
import type { InventorySave } from '../gameplay/inventory/inventory.save';

/**
 * The save file. Every change to its shape bumps `SAVE_VERSION` and adds a migration from the
 * previous version, so old saves on players' devices always load.
 */

export const SAVE_VERSION = 1;

export interface SaveData {
  readonly version: typeof SAVE_VERSION;
  /** Wall-clock time of the save (ms since epoch). */
  readonly savedAt: number;
  /** Seconds of play; the clock gathering respawns run on. */
  readonly playTime: number;
  readonly player: { readonly x: number; readonly z: number; readonly yaw: number };
  readonly inventory: InventorySave;
  readonly gathering: GatheringSave;
}

type Migration = (old: Record<string, unknown>) => Record<string, unknown>;

/** MIGRATIONS[n] upgrades a version-n save to version n+1. */
const MIGRATIONS: Readonly<Record<number, Migration>> = {};

export type LoadResult =
  | { readonly kind: 'ok'; readonly data: SaveData }
  | { readonly kind: 'empty' }
  | { readonly kind: 'newer'; readonly version: number }
  | { readonly kind: 'invalid' };

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/** Validates raw stored data and upgrades it to the current version. */
export function migrateSave(raw: unknown): LoadResult {
  if (raw === undefined || raw === null) return { kind: 'empty' };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { kind: 'invalid' };
  let data = raw as Record<string, unknown>;
  let version = data.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1)
    return { kind: 'invalid' };
  if (version > SAVE_VERSION) return { kind: 'newer', version };
  while (version < SAVE_VERSION) {
    const m = MIGRATIONS[version];
    if (!m) return { kind: 'invalid' };
    data = m(data);
    version++;
  }
  const p = (data.player ?? {}) as Record<string, unknown>;
  return {
    kind: 'ok',
    data: {
      version: SAVE_VERSION,
      savedAt: num(data.savedAt, 0),
      playTime: Math.max(0, num(data.playTime, 0)),
      player: { x: num(p.x, NaN), z: num(p.z, NaN), yaw: num(p.yaw, 0) },
      inventory: Array.isArray(data.inventory) ? (data.inventory as InventorySave) : [],
      gathering: Array.isArray(data.gathering) ? (data.gathering as GatheringSave) : [],
    },
  };
}
