import type { CropId } from '../../data/items';

export interface CropState {
  readonly id: CropId;
  /** Watered seconds of growth so far. */
  growth: number;
  /** Times harvested (fruiting crops). */
  harvests: number;
}

export interface PlotState {
  /** Play time until which the soil stays moist. */
  moistUntil: number;
  crop: CropState | null;
}

/** Only tilled tiles are stored; an absent tile is untilled field. */
export interface FarmState {
  readonly plots: Map<number, PlotState>;
  /** Watering can charges left. */
  water: number;
  /** Play time growth was last advanced to. */
  lastTick: number;
}

export const createFarmState = (water: number, now = 0): FarmState => ({
  plots: new Map(),
  water,
  lastTick: now,
});
