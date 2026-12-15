import type { CropId, ItemId, SeedId } from './items';

/**
 * Crop definitions. Times are in seconds of play while the soil is watered: crops only grow in
 * moist soil, and one watering keeps a plot moist for `WATER_SECONDS`.
 */

export const WATER_SECONDS = 300;
export const WATERING_CAN_CAPACITY = 12;
/** Growth stages: 0 seedling, 1 young, 2 growing, 3 ready to harvest. */
export const CROP_STAGES = 4;

export interface CropDef {
  readonly id: CropId;
  readonly name: string;
  readonly seed: SeedId;
  readonly produce: ItemId;
  /** Watered seconds from seed to harvest. */
  readonly growSeconds: number;
  /**
   * Fruiting crops: watered seconds to fruit again after a harvest (at most a third of
   * `growSeconds`, so the plant stays in its flowering stage), or null = single harvest.
   */
  readonly regrowSeconds: number | null;
  readonly yield: readonly [number, number];
  /** Seeds gathered back on harvest (keeps the farm self-sustaining until the shop arrives). */
  readonly seedReturn: readonly [number, number];
}

const crop = (
  id: CropId,
  name: string,
  growSeconds: number,
  yieldRange: readonly [number, number],
  seedReturn: readonly [number, number],
  regrowSeconds: number | null = null,
): CropDef => ({
  id,
  name,
  seed: `${id}Seeds`,
  produce: id,
  growSeconds,
  regrowSeconds,
  yield: yieldRange,
  seedReturn,
});

export const CROPS: Readonly<Record<CropId, CropDef>> = {
  carrot: crop('carrot', 'Carrot', 180, [1, 2], [1, 2]),
  wheat: crop('wheat', 'Wheat', 240, [2, 3], [1, 2]),
  potato: crop('potato', 'Potato', 300, [2, 4], [1, 1]),
  strawberry: crop('strawberry', 'Strawberry', 300, [2, 3], [0, 1], 100),
  corn: crop('corn', 'Corn', 420, [1, 2], [1, 2]),
  pumpkin: crop('pumpkin', 'Pumpkin', 540, [1, 1], [1, 2]),
};

export const CROP_IDS = Object.keys(CROPS) as CropId[];

export const isCropId = (v: unknown): v is CropId =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(CROPS, v);
