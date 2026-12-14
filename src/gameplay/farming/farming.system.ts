import { createRng } from '../../core/rng';
import { CROP_STAGES, CROPS, WATER_SECONDS, WATERING_CAN_CAPACITY } from '../../data/crops';
import type { CropId, ItemId } from '../../data/items';
import type { CropState, FarmState, PlotState } from './farming.state';

/**
 * Farming rules (pure, no rendering): till, plant, water, grow, harvest. Time is play time in
 * seconds. Crops grow only while their soil is moist.
 */

export type FarmAction = 'till' | 'plant' | 'water' | 'harvest';

export const isMoist = (plot: PlotState, now: number): boolean => plot.moistUntil > now;

export function growthFraction(crop: CropState): number {
  return Math.min(crop.growth / CROPS[crop.id].growSeconds, 1);
}

export const isMature = (crop: CropState): boolean => growthFraction(crop) >= 1;

/** 0 seedling · 1 young · 2 growing · 3 ready. */
export function cropStage(crop: CropState): number {
  const f = growthFraction(crop);
  return f >= 1 ? CROP_STAGES - 1 : Math.min(Math.floor(f * (CROP_STAGES - 1)), CROP_STAGES - 2);
}

/** Seconds of watered growth still needed. */
export const secondsToHarvest = (crop: CropState): number =>
  Math.max(0, CROPS[crop.id].growSeconds - crop.growth);

export function till(state: FarmState, tile: number, now: number): boolean {
  if (state.plots.has(tile)) return false;
  state.plots.set(tile, { moistUntil: now, crop: null });
  return true;
}

export function plant(state: FarmState, tile: number, crop: CropId): boolean {
  const plot = state.plots.get(tile);
  if (!plot || plot.crop) return false;
  plot.crop = { id: crop, growth: 0, harvests: 0 };
  return true;
}

/** Waters a tilled tile using one charge of the can. */
export function water(state: FarmState, tile: number, now: number): boolean {
  const plot = state.plots.get(tile);
  if (!plot || state.water <= 0) return false;
  state.water -= 1;
  plot.moistUntil = now + WATER_SECONDS;
  return true;
}

export function refill(state: FarmState): boolean {
  if (state.water >= WATERING_CAN_CAPACITY) return false;
  state.water = WATERING_CAN_CAPACITY;
  return true;
}

export interface HarvestResult {
  readonly crop: CropId;
  readonly drops: readonly { item: ItemId; qty: number }[];
  /** The plant stays and fruits again. */
  readonly regrows: boolean;
}

export function harvest(state: FarmState, tile: number, seed: number): HarvestResult | null {
  const plot = state.plots.get(tile);
  const crop = plot?.crop;
  if (!plot || !crop || !isMature(crop)) return null;
  const def = CROPS[crop.id];
  const rng = createRng(seed ^ (tile * 2654435761));
  const roll = ([a, b]: readonly [number, number]) => a + Math.floor(rng() * (b - a + 1));
  const drops = [
    { item: def.produce, qty: roll(def.yield) },
    { item: def.seed as ItemId, qty: roll(def.seedReturn) },
  ].filter((d) => d.qty > 0);
  const regrows = def.regrowSeconds !== null;
  if (regrows) {
    // Back to the flowering stage (never below it).
    crop.growth = Math.max(
      def.growSeconds - def.regrowSeconds,
      Math.ceil((def.growSeconds * 2) / 3),
    );
    crop.harvests++;
  } else {
    plot.crop = null;
  }
  return { crop: crop.id, drops, regrows };
}

/**
 * Advances every crop to `now`: each grows by the time its soil was moist since the last tick.
 * Returns the tiles whose growth stage changed.
 */
export function advance(state: FarmState, now: number): number[] {
  const from = state.lastTick;
  state.lastTick = now;
  if (now <= from) return [];
  const changed: number[] = [];
  for (const [tile, plot] of state.plots) {
    const crop = plot.crop;
    if (!crop || isMature(crop)) continue;
    const wet = Math.min(now, plot.moistUntil) - from;
    if (wet <= 0) continue;
    const before = cropStage(crop);
    crop.growth = Math.min(crop.growth + wet, CROPS[crop.id].growSeconds);
    if (cropStage(crop) !== before) changed.push(tile);
  }
  return changed;
}

/** What the contextual action does on a tile, given the selected seed and what's owned. */
export function actionForTile(
  state: FarmState,
  tile: number,
  now: number,
  hasSeed: boolean,
): FarmAction | null {
  const plot = state.plots.get(tile);
  if (!plot) return 'till';
  if (plot.crop) {
    if (isMature(plot.crop)) return 'harvest';
    return isMoist(plot, now) ? null : 'water';
  }
  if (hasSeed) return 'plant';
  return isMoist(plot, now) ? null : 'water';
}

/** A fresh game's farm: a row of ripe wheat and a row of growing carrots by the gate. */
export function createStarterFarm(state: FarmState, tiles: readonly number[][], now: number): void {
  const [wheat = [], carrots = []] = tiles;
  for (const t of wheat) {
    state.plots.set(t, {
      moistUntil: now,
      crop: { id: 'wheat', growth: CROPS.wheat.growSeconds, harvests: 0 },
    });
  }
  for (const t of carrots) {
    state.plots.set(t, {
      moistUntil: now + WATER_SECONDS,
      crop: { id: 'carrot', growth: CROPS.carrot.growSeconds * 0.45, harvests: 0 },
    });
  }
}
