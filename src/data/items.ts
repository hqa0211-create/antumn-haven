import { FISH, type FishId } from './fish';

/**
 * Item definitions. Data only: names, categories, stack sizes. Icons live in the UI
 * (`ui/components/ItemIcon.tsx`) and 3D models in the view layer, both keyed by `ItemId`.
 */

export type CropId = 'carrot' | 'potato' | 'pumpkin' | 'wheat' | 'strawberry' | 'corn';
export type SeedId = `${CropId}Seeds`;

export type ItemId =
  | 'wood'
  | 'stone'
  | 'branch'
  | 'berries'
  | 'axe'
  | 'pickaxe'
  | 'hoe'
  | 'wateringCan'
  | 'fishingRod'
  | 'hammer'
  | ProductId
  | CropId
  | SeedId
  | FishId;
export type ProductId = 'egg' | 'duckEgg' | 'milk' | 'wool';
export type ItemCategory = 'resource' | 'food' | 'tool' | 'seed' | 'crop' | 'fish' | 'product';
export type ToolId = Extract<
  ItemId,
  'axe' | 'pickaxe' | 'hoe' | 'wateringCan' | 'fishingRod' | 'hammer'
>;

export interface ItemDef {
  readonly id: ItemId;
  readonly name: string;
  readonly category: ItemCategory;
  /** Maximum per inventory slot (1 = not stackable). */
  readonly stack: number;
  readonly description: string;
}

export const ITEMS: Readonly<Record<ItemId, ItemDef>> = {
  wood: {
    id: 'wood',
    name: 'Wood',
    category: 'resource',
    stack: 99,
    description: 'Sturdy logs from autumn trees. For building and crafting.',
  },
  stone: {
    id: 'stone',
    name: 'Stone',
    category: 'resource',
    stack: 99,
    description: 'Rough stone chipped from boulders.',
  },
  branch: {
    id: 'branch',
    name: 'Branch',
    category: 'resource',
    stack: 99,
    description: 'A dry branch from the forest floor. Handy for tools and fences.',
  },
  berries: {
    id: 'berries',
    name: 'Wild Berries',
    category: 'food',
    stack: 99,
    description: 'Sweet autumn berries picked from bushes.',
  },
  axe: {
    id: 'axe',
    name: 'Axe',
    category: 'tool',
    stack: 1,
    description: 'Chops trees for wood. Leaves a stump behind.',
  },
  pickaxe: {
    id: 'pickaxe',
    name: 'Pickaxe',
    category: 'tool',
    stack: 1,
    description: 'Breaks boulders into stone.',
  },
  hoe: {
    id: 'hoe',
    name: 'Hoe',
    category: 'tool',
    stack: 1,
    description: 'Tills the farm field into soft soil, ready for seeds.',
  },
  wateringCan: {
    id: 'wateringCan',
    name: 'Watering Can',
    category: 'tool',
    stack: 1,
    description: 'Waters crops so they grow. Refill it at the well, the lake or the river.',
  },
  fishingRod: {
    id: 'fishingRod',
    name: 'Fishing Rod',
    category: 'tool',
    stack: 1,
    description: 'Cast from the lake shore, the dock or the river fishing spots.',
  },
  hammer: {
    id: 'hammer',
    name: 'Hammer',
    category: 'tool',
    stack: 1,
    description: 'Builds houses, coops, chests, fences, lamps and furniture on the building plots.',
  },
  egg: {
    id: 'egg',
    name: 'Egg',
    category: 'product',
    stack: 99,
    description: 'A fresh brown egg from one of your hens.',
  },
  duckEgg: {
    id: 'duckEgg',
    name: 'Duck Egg',
    category: 'product',
    stack: 99,
    description: 'A big pale-blue egg from the lake ducks.',
  },
  milk: {
    id: 'milk',
    name: 'Milk',
    category: 'product',
    stack: 99,
    description: 'Creamy milk from a happy cow.',
  },
  wool: {
    id: 'wool',
    name: 'Wool',
    category: 'product',
    stack: 99,
    description: 'Soft, warm wool sheared from a sheep.',
  },
  ...fishItems(),
  ...cropItems('carrot', 'Carrot', 'Crunchy and sweet.', 'Plant in tilled soil. Ready quickly.'),
  ...cropItems('potato', 'Potato', 'Earthy and filling.', 'Seed potatoes for tilled soil.'),
  ...cropItems(
    'pumpkin',
    'Pumpkin',
    'The pride of every autumn farm.',
    'Slow-growing, worth the wait.',
  ),
  ...cropItems('wheat', 'Wheat', 'Golden sheaves for flour and feed.', 'Sow in tilled soil.'),
  ...cropItems(
    'strawberry',
    'Strawberries',
    'Bright red and juicy.',
    'Keeps fruiting after each harvest.',
  ),
  ...cropItems('corn', 'Corn', 'Tall stalks with sunny cobs.', 'Grows tall; give it time.'),
};

function cropItems(
  crop: CropId,
  name: string,
  produceText: string,
  seedText: string,
): Record<CropId | SeedId, ItemDef> {
  const seed: SeedId = `${crop}Seeds`;
  const seedName = crop === 'potato' ? 'Seed Potatoes' : `${name.replace(/ies$/, 'y')} Seeds`;
  return {
    [crop]: { id: crop, name, category: 'crop', stack: 99, description: produceText },
    [seed]: { id: seed, name: seedName, category: 'seed', stack: 99, description: seedText },
  } as Record<CropId | SeedId, ItemDef>;
}

function fishItems(): Record<FishId, ItemDef> {
  const out = {} as Record<FishId, ItemDef>;
  for (const f of Object.values(FISH))
    out[f.id] = { id: f.id, name: f.name, category: 'fish', stack: 99, description: f.description };
  return out;
}

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

export const isItemId = (v: unknown): v is ItemId =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, v);

/** What a new game starts with. */
export const STARTING_ITEMS: readonly { item: ItemId; qty: number }[] = [
  { item: 'axe', qty: 1 },
  { item: 'pickaxe', qty: 1 },
  ...FARM_STARTER_ITEMS(),
  { item: 'fishingRod', qty: 1 },
  { item: 'hammer', qty: 1 },
];

/** The farming kit (also given to players whose save predates farming). */
export function FARM_STARTER_ITEMS(): { item: ItemId; qty: number }[] {
  return [
    { item: 'hoe', qty: 1 },
    { item: 'wateringCan', qty: 1 },
    { item: 'carrotSeeds', qty: 10 },
    { item: 'wheatSeeds', qty: 10 },
    { item: 'potatoSeeds', qty: 6 },
    { item: 'strawberrySeeds', qty: 5 },
    { item: 'cornSeeds', qty: 5 },
    { item: 'pumpkinSeeds', qty: 4 },
  ];
}
