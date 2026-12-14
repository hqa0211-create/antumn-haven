/**
 * Item definitions. Data only: names, categories, stack sizes. Icons live in the UI
 * (`ui/components/ItemIcon.tsx`) and 3D models in the view layer, both keyed by `ItemId`.
 */

export type ItemId = 'wood' | 'stone' | 'branch' | 'berries' | 'axe' | 'pickaxe';
export type ItemCategory = 'resource' | 'food' | 'tool';
export type ToolId = Extract<ItemId, 'axe' | 'pickaxe'>;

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
};

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

export const isItemId = (v: unknown): v is ItemId =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, v);

/** What a new game starts with. */
export const STARTING_ITEMS: readonly { item: ItemId; qty: number }[] = [
  { item: 'axe', qty: 1 },
  { item: 'pickaxe', qty: 1 },
];
