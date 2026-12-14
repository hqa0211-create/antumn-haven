import type { ItemId } from './items';

/**
 * Everything the player can build: houses, coops, chests, fences, lamps and furniture. Data only
 * (names, costs, footprints, collision); rules live in `gameplay/building/building.system.ts`
 * and models in `gameplay/building/building.models.ts`, both keyed by `BuildableId`.
 *
 * Local axes: a structure's front (a door, a chest's lid, a bench's seat) faces local +z; `w` is
 * its size along local x and `d` along local z, in metres.
 */

export type BuildableId =
  | 'woodenHouse'
  | 'chickenCoop'
  | 'storageChest'
  | 'fence'
  | 'fenceGate'
  | 'lampPost'
  | 'pumpkinLantern'
  | 'bench'
  | 'picnicTable'
  | 'chair'
  | 'planter';

export type BuildCategory = 'buildings' | 'fences' | 'lights' | 'furniture';

export interface Cost {
  readonly item: ItemId;
  readonly qty: number;
}

/** How the player bumps into it: a box the size of the footprint, a post, or nothing. */
export type BuildCollider =
  | { readonly kind: 'box'; readonly inset: number }
  | { readonly kind: 'circle'; readonly r: number }
  | { readonly kind: 'none' };

export interface BuildableDef {
  readonly id: BuildableId;
  readonly name: string;
  readonly category: BuildCategory;
  readonly description: string;
  readonly cost: readonly Cost[];
  readonly w: number;
  readonly d: number;
  /** Rough height (m), for the selection marker. */
  readonly h: number;
  readonly collider: BuildCollider;
  /** Most the ground may rise across the footprint (m). */
  readonly maxStep: number;
  /** Seconds the construction animation takes. */
  readonly buildTime: number;
}

export const BUILD_CATEGORIES: readonly { id: BuildCategory; name: string }[] = [
  { id: 'buildings', name: 'Buildings' },
  { id: 'fences', name: 'Fences' },
  { id: 'lights', name: 'Lights' },
  { id: 'furniture', name: 'Furniture' },
];

export const BUILDABLES: Readonly<Record<BuildableId, BuildableDef>> = {
  woodenHouse: {
    id: 'woodenHouse',
    name: 'Wooden House',
    category: 'buildings',
    description: 'A snug log house with a mossy roof, glowing windows and a stone chimney.',
    cost: [
      { item: 'wood', qty: 30 },
      { item: 'stone', qty: 12 },
      { item: 'branch', qty: 6 },
    ],
    w: 5.4,
    d: 4.8,
    h: 5.4,
    collider: { kind: 'box', inset: 0 },
    maxStep: 0.75,
    buildTime: 1.6,
  },
  chickenCoop: {
    id: 'chickenCoop',
    name: 'Chicken Coop',
    category: 'buildings',
    description: 'A cosy coop on stilts with a ramp and nesting box, ready for a flock.',
    cost: [
      { item: 'wood', qty: 14 },
      { item: 'stone', qty: 4 },
      { item: 'branch', qty: 6 },
    ],
    w: 2.8,
    d: 2.2,
    h: 2.6,
    collider: { kind: 'box', inset: 0.1 },
    maxStep: 0.6,
    buildTime: 1.2,
  },
  storageChest: {
    id: 'storageChest',
    name: 'Storage Chest',
    category: 'buildings',
    description: 'A sturdy chest with 18 slots. Open it to store what your satchel can’t carry.',
    cost: [
      { item: 'wood', qty: 8 },
      { item: 'branch', qty: 2 },
    ],
    w: 1.0,
    d: 0.65,
    h: 0.8,
    collider: { kind: 'box', inset: 0 },
    maxStep: 0.4,
    buildTime: 0.7,
  },
  fence: {
    id: 'fence',
    name: 'Fence',
    category: 'fences',
    description: 'A 2 m rail fence. Segments join end to end and at corners.',
    cost: [{ item: 'wood', qty: 2 }],
    w: 2.0,
    d: 0.24,
    h: 1.1,
    collider: { kind: 'box', inset: 0 },
    maxStep: 0.6,
    buildTime: 0.5,
  },
  fenceGate: {
    id: 'fenceGate',
    name: 'Fence Gate',
    category: 'fences',
    description: 'A 2 m gate that swings open as you walk through.',
    cost: [
      { item: 'wood', qty: 3 },
      { item: 'branch', qty: 1 },
    ],
    w: 2.0,
    d: 0.24,
    h: 1.2,
    collider: { kind: 'none' },
    maxStep: 0.5,
    buildTime: 0.6,
  },
  lampPost: {
    id: 'lampPost',
    name: 'Lamp Post',
    category: 'lights',
    description: 'A tall post with a warm lantern to light the way.',
    cost: [
      { item: 'wood', qty: 3 },
      { item: 'stone', qty: 1 },
    ],
    w: 0.5,
    d: 0.5,
    h: 2.2,
    collider: { kind: 'circle', r: 0.16 },
    maxStep: 0.6,
    buildTime: 0.6,
  },
  pumpkinLantern: {
    id: 'pumpkinLantern',
    name: 'Pumpkin Lantern',
    category: 'lights',
    description: 'A grinning carved pumpkin with a candle inside. Made from one of your pumpkins.',
    cost: [
      { item: 'pumpkin', qty: 1 },
      { item: 'branch', qty: 1 },
    ],
    w: 0.7,
    d: 0.7,
    h: 0.7,
    collider: { kind: 'circle', r: 0.3 },
    maxStep: 0.4,
    buildTime: 0.5,
  },
  bench: {
    id: 'bench',
    name: 'Garden Bench',
    category: 'furniture',
    description: 'A slatted bench with a backrest, for watching the leaves fall.',
    cost: [{ item: 'wood', qty: 5 }],
    w: 1.7,
    d: 0.65,
    h: 1.0,
    collider: { kind: 'box', inset: 0.05 },
    maxStep: 0.4,
    buildTime: 0.6,
  },
  picnicTable: {
    id: 'picnicTable',
    name: 'Picnic Table',
    category: 'furniture',
    description: 'A table with two benches, for harvest suppers outdoors.',
    cost: [{ item: 'wood', qty: 8 }],
    w: 2.0,
    d: 1.8,
    h: 0.9,
    collider: { kind: 'box', inset: 0.1 },
    maxStep: 0.4,
    buildTime: 0.8,
  },
  chair: {
    id: 'chair',
    name: 'Wooden Chair',
    category: 'furniture',
    description: 'A simple chair with a cushion.',
    cost: [
      { item: 'wood', qty: 3 },
      { item: 'branch', qty: 1 },
    ],
    w: 0.6,
    d: 0.6,
    h: 1.0,
    collider: { kind: 'circle', r: 0.26 },
    maxStep: 0.4,
    buildTime: 0.5,
  },
  planter: {
    id: 'planter',
    name: 'Flower Planter',
    category: 'furniture',
    description: 'A wooden box of autumn flowers.',
    cost: [
      { item: 'wood', qty: 3 },
      { item: 'stone', qty: 2 },
    ],
    w: 1.3,
    d: 0.55,
    h: 0.7,
    collider: { kind: 'box', inset: 0.02 },
    maxStep: 0.4,
    buildTime: 0.5,
  },
};

export const BUILDABLE_IDS = Object.keys(BUILDABLES) as BuildableId[];

export const isBuildableId = (v: unknown): v is BuildableId =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(BUILDABLES, v);

/** Slots in a storage chest. */
export const CHEST_SLOTS = 18;
/** Most structures a farm can hold (keeps the frame rate steady on tablets). */
export const MAX_STRUCTURES = 400;

/** Placement grid options: a grid step in metres, or free placement. */
export type SnapMode = '1' | '0.5' | 'free';
export const SNAP_MODES: readonly SnapMode[] = ['1', '0.5', 'free'];
export const SNAP_STEP: Readonly<Record<SnapMode, number>> = { '1': 1, '0.5': 0.5, free: 0 };
/** Rotation step per snap mode (radians): 45° on the grid, 15° when placing freely. */
export const ROTATE_STEP: Readonly<Record<SnapMode, number>> = {
  '1': Math.PI / 4,
  '0.5': Math.PI / 4,
  free: Math.PI / 12,
};
export const SNAP_NAMES: Readonly<Record<SnapMode, string>> = {
  '1': '1 m',
  '0.5': '½ m',
  free: 'Free',
};
