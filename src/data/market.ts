import { ANIMALS, type AnimalKind } from './animals';
import { FISH, type Rarity } from './fish';
import { type ItemId, ITEMS } from './items';

/**
 * The village market: what the merchant pays for the player's goods, and what's for sale.
 * Data only. Prices are in coins.
 */

const FISH_PRICE: Record<Rarity, number> = { common: 10, uncommon: 22, rare: 48, legendary: 130 };

const SELL: Partial<Record<ItemId, number>> = {
  wood: 2,
  stone: 3,
  branch: 1,
  berries: 4,
  carrot: 8,
  wheat: 6,
  potato: 11,
  strawberry: 9,
  corn: 15,
  pumpkin: 26,
  egg: ANIMALS.chicken.productPrice,
  duckEgg: ANIMALS.duck.productPrice,
  milk: ANIMALS.cow.productPrice,
  wool: ANIMALS.sheep.productPrice,
};

/** What the merchant pays for one, or null if they don't buy it (tools, seeds). */
export function sellPrice(item: ItemId): number | null {
  const def = ITEMS[item];
  if (def.category === 'fish') return FISH_PRICE[FISH[item as keyof typeof FISH].rarity];
  return SELL[item] ?? null;
}

export type ShopGoods =
  | { readonly kind: 'item'; readonly item: ItemId; readonly qty: number }
  | { readonly kind: 'animal'; readonly animal: AnimalKind };

export interface ShopEntry {
  readonly id: string;
  readonly section: 'seeds' | 'supplies' | 'animals';
  readonly goods: ShopGoods;
  readonly price: number;
  readonly note?: string;
}

const seeds = (crop: string, price: number): ShopEntry => ({
  id: `${crop}Seeds`,
  section: 'seeds',
  goods: { kind: 'item', item: `${crop}Seeds` as ItemId, qty: 5 },
  price,
});

/** Everything for sale. Seeds come in packets of five. */
export const SHOP: readonly ShopEntry[] = [
  seeds('carrot', 15),
  seeds('wheat', 15),
  seeds('potato', 25),
  seeds('strawberry', 40),
  seeds('corn', 35),
  seeds('pumpkin', 50),
  {
    id: 'wood',
    section: 'supplies',
    goods: { kind: 'item', item: 'wood', qty: 10 },
    price: 35,
  },
  {
    id: 'stone',
    section: 'supplies',
    goods: { kind: 'item', item: 'stone', qty: 10 },
    price: 45,
  },
  {
    id: 'feed',
    section: 'supplies',
    goods: { kind: 'item', item: 'wheat', qty: 5 },
    price: 30,
    note: 'Animal feed',
  },
  { id: 'chicken', section: 'animals', goods: { kind: 'animal', animal: 'chicken' }, price: 80 },
  { id: 'duck', section: 'animals', goods: { kind: 'animal', animal: 'duck' }, price: 95 },
  { id: 'sheep', section: 'animals', goods: { kind: 'animal', animal: 'sheep' }, price: 260 },
  { id: 'cow', section: 'animals', goods: { kind: 'animal', animal: 'cow' }, price: 360 },
];

/** How many of each animal the pasture and pond hold (hens are limited by coop room). */
export const ANIMAL_LIMITS: Readonly<Record<Exclude<AnimalKind, 'chicken'>, number>> = {
  cow: 4,
  sheep: 6,
  duck: 6,
};

/** Coins a new game starts with. */
export const STARTING_COINS = 50;
