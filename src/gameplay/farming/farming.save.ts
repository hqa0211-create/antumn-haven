import { CROPS, isCropId, WATERING_CAN_CAPACITY } from '../../data/crops';
import { createFarmState, type FarmState } from './farming.state';
import type { Farmland } from './farmland';

/** Saved form: plots as [tile, moistUntil, cropId | null, growth, harvests]. */
export interface FarmSave {
  readonly plots: [number, number, string | null, number, number][];
  readonly water: number;
  readonly lastTick: number;
}

export function serializeFarm(state: FarmState): FarmSave {
  return {
    plots: [...state.plots].map(([t, p]) => [
      t,
      p.moistUntil,
      p.crop?.id ?? null,
      p.crop?.growth ?? 0,
      p.crop?.harvests ?? 0,
    ]),
    water: state.water,
    lastTick: state.lastTick,
  };
}

const finite = (v: unknown, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : d;

/** Restores the farm, dropping tiles outside the farmland and repairing bad values. */
export function deserializeFarm(data: unknown, land: Farmland, now: number): FarmState {
  const raw = (data ?? {}) as Partial<Record<keyof FarmSave, unknown>>;
  const state = createFarmState(
    Math.max(
      0,
      Math.min(Math.floor(finite(raw.water, WATERING_CAN_CAPACITY)), WATERING_CAN_CAPACITY),
    ),
    finite(raw.lastTick, now),
  );
  if (!Array.isArray(raw.plots)) return state;
  for (const entry of raw.plots) {
    if (!Array.isArray(entry)) continue;
    const [tile, moist, crop, growth, harvests] = entry as unknown[];
    if (typeof tile !== 'number' || !land.usable.has(tile)) continue;
    state.plots.set(tile, {
      moistUntil: finite(moist, 0),
      crop: isCropId(crop)
        ? {
            id: crop,
            growth: Math.max(0, Math.min(finite(growth, 0), CROPS[crop].growSeconds)),
            harvests: Math.max(0, Math.floor(finite(harvests, 0))),
          }
        : null,
    });
  }
  return state;
}
