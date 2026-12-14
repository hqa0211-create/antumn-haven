import { FARM_STARTER_ITEMS, ITEMS } from '../data/items';
import type { AnimalsSave } from '../gameplay/animals/animals.save';
import type { BuildingSave } from '../gameplay/building/building.save';
import type { FarmSave } from '../gameplay/farming/farming.save';
import type { FishingSave } from '../gameplay/fishing/fishing.save';
import type { GatheringSave } from '../gameplay/gathering/gathering.save';
import type { InventorySave } from '../gameplay/inventory/inventory.save';
import type { ProgressionSave } from '../gameplay/progression/progression.system';
import type { ClockSave } from '../gameplay/time/time.system';

/**
 * The save file. Every change to its shape bumps `SAVE_VERSION` and adds a migration from the
 * previous version, so old saves on players' devices always load.
 */

export const SAVE_VERSION = 5;

export interface SaveData {
  readonly version: typeof SAVE_VERSION;
  /** Wall-clock time of the save (ms since epoch). */
  readonly savedAt: number;
  /** Seconds of play; the clock gathering respawns run on. */
  readonly playTime: number;
  readonly player: { readonly x: number; readonly z: number; readonly yaw: number };
  readonly inventory: InventorySave;
  readonly gathering: GatheringSave;
  /** Null = the farm has never been set up (a fresh starter farm is created). */
  readonly farm: FarmSave | null;
  readonly selectedSeed: string | null;
  /** The fish journal (null = nothing caught yet). */
  readonly fishing: FishingSave | null;
  /** Everything the player has built, and what's in the chests (null = nothing yet). */
  readonly buildings: BuildingSave | null;
  /** Day number and time of day (null = a new game's first morning). */
  readonly clock: ClockSave | null;
  /** The farm animals (null = a new flock is set up). */
  readonly animals: AnimalsSave | null;
  /** Coins, quests and the day's objectives (null = a new game's). */
  readonly progression: ProgressionSave | null;
  /** The hotbar slot in hand (index into the satchel's first row), or null for none. */
  readonly selectedSlot: number | null;
}

type Migration = (old: Record<string, unknown>) => Record<string, unknown>;

/** MIGRATIONS[n] upgrades a version-n save to version n+1. */
const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // v1 → v2 (farming): hand existing players the farming kit; their farm starts fresh.
  1: (old) => {
    const inventory = Array.isArray(old.inventory) ? [...(old.inventory as unknown[])] : [];
    while (inventory.length < 24) inventory.push(null);
    for (const { item, qty } of FARM_STARTER_ITEMS()) {
      const free = inventory.indexOf(null);
      if (free < 0) break;
      inventory[free] = { item, qty: Math.min(qty, ITEMS[item].stack) };
    }
    return { ...old, version: 2, inventory, farm: null, selectedSeed: null };
  },
  // v2 → v3 (fishing): hand existing players a fishing rod; the journal starts empty.
  2: (old) => {
    const inventory = Array.isArray(old.inventory) ? [...(old.inventory as unknown[])] : [];
    while (inventory.length < 24) inventory.push(null);
    const has = inventory.some((s) => (s as { item?: unknown } | null)?.item === 'fishingRod');
    const free = inventory.indexOf(null);
    if (!has && free >= 0) inventory[free] = { item: 'fishingRod', qty: 1 };
    return { ...old, version: 3, inventory, fishing: null };
  },
  // v3 → v4 (building): hand existing players a hammer; their farm has no structures yet.
  3: (old) => {
    const inventory = Array.isArray(old.inventory) ? [...(old.inventory as unknown[])] : [];
    while (inventory.length < 24) inventory.push(null);
    const has = inventory.some((s) => (s as { item?: unknown } | null)?.item === 'hammer');
    const free = inventory.indexOf(null);
    if (!has && free >= 0) inventory[free] = { item: 'hammer', qty: 1 };
    return { ...old, version: 4, inventory, buildings: null };
  },
  // v4 → v5 (day and night, animals, progression): everything new starts fresh.
  4: (old) => ({
    ...old,
    version: 5,
    clock: null,
    animals: null,
    progression: null,
    selectedSlot: null,
  }),
};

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
      farm: data.farm && typeof data.farm === 'object' ? (data.farm as FarmSave) : null,
      selectedSeed: typeof data.selectedSeed === 'string' ? data.selectedSeed : null,
      fishing:
        data.fishing && typeof data.fishing === 'object' ? (data.fishing as FishingSave) : null,
      buildings:
        data.buildings && typeof data.buildings === 'object'
          ? (data.buildings as BuildingSave)
          : null,
      clock: data.clock && typeof data.clock === 'object' ? (data.clock as ClockSave) : null,
      animals:
        data.animals && typeof data.animals === 'object' ? (data.animals as AnimalsSave) : null,
      progression:
        data.progression && typeof data.progression === 'object'
          ? (data.progression as ProgressionSave)
          : null,
      selectedSlot:
        typeof data.selectedSlot === 'number' && Number.isInteger(data.selectedSlot)
          ? data.selectedSlot
          : null,
    },
  };
}
