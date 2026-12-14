import { CHEST_SLOTS, isBuildableId, SNAP_MODES, type SnapMode } from '../../data/buildings';
import {
  deserializeInventory,
  type InventorySave,
  serializeInventory,
} from '../inventory/inventory.save';
import { createBuildingState, type BuildingState } from './building.state';
import { normalizeAngle } from './building.system';

/** Saved form: [id, type, x, z, rot] per structure, chest contents by id, grid choice. */
export interface BuildingSave {
  readonly structures: [number, string, number, number, number][];
  readonly chests: [number, InventorySave][];
  readonly snap: string;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export function serializeBuilding(state: BuildingState): BuildingSave {
  return {
    structures: [...state.structures.values()].map((s) => [
      s.id,
      s.type,
      r3(s.x),
      r3(s.z),
      Math.round(s.rot * 10000) / 10000,
    ]),
    chests: [...state.chests].map(([id, inv]) => [id, serializeInventory(inv)]),
    snap: state.snap,
  };
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Rebuilds the farm's structures, skipping anything unknown or damaged. */
export function deserializeBuilding(data: unknown): BuildingState {
  const state = createBuildingState();
  if (!data || typeof data !== 'object') return state;
  const raw = data as Partial<Record<keyof BuildingSave, unknown>>;
  if (Array.isArray(raw.structures)) {
    for (const e of raw.structures) {
      if (!Array.isArray(e)) continue;
      const [id, type, x, z, rot] = e as unknown[];
      if (!finite(id) || !Number.isInteger(id) || id < 1 || state.structures.has(id)) continue;
      if (!isBuildableId(type) || !finite(x) || !finite(z) || !finite(rot)) continue;
      state.structures.set(id, { id, type, x, z, rot: normalizeAngle(rot) });
      state.nextId = Math.max(state.nextId, id + 1);
    }
  }
  const saved = new Map<number, unknown>();
  if (Array.isArray(raw.chests))
    for (const e of raw.chests) if (Array.isArray(e) && finite(e[0])) saved.set(e[0], e[1]);
  // Every chest gets its contents back (or starts empty).
  for (const s of state.structures.values())
    if (s.type === 'storageChest')
      state.chests.set(s.id, deserializeInventory(saved.get(s.id) ?? null, CHEST_SLOTS));
  if (SNAP_MODES.includes(raw.snap as SnapMode)) state.snap = raw.snap as SnapMode;
  return state;
}
