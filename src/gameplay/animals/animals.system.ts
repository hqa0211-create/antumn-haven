import {
  ANIMALS,
  type AnimalKind,
  BONUS_FRIENDSHIP,
  CHICKENS_PER_COOP,
  FEED_ITEM,
  MAX_FRIENDSHIP,
} from '../../data/animals';
import type { ItemId } from '../../data/items';
import type { InventoryState } from '../inventory/inventory.state';
import { addItem, countItem, removeItem, spaceFor } from '../inventory/inventory.system';

/**
 * Farm animals: who lives where, friendship, and their produce. Pure functions on
 * `AnimalsState`, no rendering or movement (the feature moves them around).
 */

/** Where an animal lives: the pasture, the lake, or a coop the player built (by structure id). */
export type AnimalHome = 'pasture' | 'lake' | `coop:${number}`;

export interface AnimalState {
  readonly id: number;
  readonly kind: AnimalKind;
  readonly name: string;
  home: AnimalHome;
  x: number;
  z: number;
  yaw: number;
  /** Hearts, 0..MAX_FRIENDSHIP (halves count). */
  friendship: number;
  /** Seconds of play towards the next product. */
  produce: number;
  /** A product is waiting to be collected. */
  ready: boolean;
  /** Where the egg was laid (animals that lay eggs). */
  egg: { x: number; z: number } | null;
  /** The last day it was petted / fed (each once a day). */
  pettedDay: number;
  fedDay: number;
}

export interface AnimalsState {
  readonly animals: Map<number, AnimalState>;
  nextId: number;
  /** Built coops up to this structure id have been given their hens. */
  stockedCoops: number;
}

export type AnimalAction = 'collect' | 'pet' | 'feed';

export function createAnimalsState(): AnimalsState {
  return { animals: new Map(), nextId: 1, stockedCoops: 0 };
}

/** The next unused name for a kind (names repeat with a number once all are used). */
function nextName(state: AnimalsState, kind: AnimalKind): string {
  const names = ANIMALS[kind].names;
  const taken = new Set([...state.animals.values()].map((a) => a.name));
  for (const n of names) if (!taken.has(n)) return n;
  for (let i = 2; ; i++) for (const n of names) if (!taken.has(`${n} ${i}`)) return `${n} ${i}`;
}

export function addAnimal(
  state: AnimalsState,
  kind: AnimalKind,
  home: AnimalHome,
  x: number,
  z: number,
  ready = false,
): AnimalState {
  const a: AnimalState = {
    id: state.nextId++,
    kind,
    name: nextName(state, kind),
    home,
    x,
    z,
    yaw: 0,
    friendship: 0,
    produce: 0,
    ready,
    egg: null,
    pettedDay: 0,
    fedDay: 0,
  };
  state.animals.set(a.id, a);
  return a;
}

export const animalsOf = (state: AnimalsState, kind: AnimalKind): AnimalState[] =>
  [...state.animals.values()].filter((a) => a.kind === kind);

/** Chickens living in a coop (or the pasture's starter coop). */
export const chickensIn = (state: AnimalsState, home: AnimalHome): number =>
  [...state.animals.values()].filter((a) => a.kind === 'chicken' && a.home === home).length;

/** A coop with room for one more hen (the pasture's starter coop first), or null. */
export function coopWithRoom(state: AnimalsState, coopIds: readonly number[]): AnimalHome | null {
  if (chickensIn(state, 'pasture') < CHICKENS_PER_COOP) return 'pasture';
  for (const id of coopIds) {
    const home: AnimalHome = `coop:${id}`;
    if (chickensIn(state, home) < CHICKENS_PER_COOP) return home;
  }
  return null;
}

/**
 * Keeps hens in step with the coops that exist: a coop that was taken down sends its hens to
 * the pasture. Returns the hens that moved.
 */
export function rehomeChickens(state: AnimalsState, coopIds: readonly number[]): AnimalState[] {
  const live = new Set(coopIds.map((id) => `coop:${id}`));
  const moved: AnimalState[] = [];
  for (const a of state.animals.values()) {
    if (a.home.startsWith('coop:') && !live.has(a.home)) {
      a.home = 'pasture';
      moved.push(a);
    }
  }
  return moved;
}

/**
 * Advances production by `dt` seconds of play. Returns the animals whose product just became
 * ready (so the feature can lay an egg or fluff up a sheep).
 */
export function advanceProduction(state: AnimalsState, dt: number): AnimalState[] {
  const done: AnimalState[] = [];
  if (dt <= 0) return done;
  for (const a of state.animals.values()) {
    if (a.ready) continue;
    a.produce += dt;
    if (a.produce >= ANIMALS[a.kind].produceSeconds) {
      a.produce = 0;
      a.ready = true;
      done.push(a);
    }
  }
  return done;
}

/** What the action button does for this animal now, if anything. */
export function actionFor(a: AnimalState, day: number, hasFeed: boolean): AnimalAction | null {
  if (a.ready) return 'collect';
  if (a.pettedDay !== day) return 'pet';
  if (a.fedDay !== day && hasFeed) return 'feed';
  return null;
}

export type CollectResult =
  | { readonly ok: true; readonly item: ItemId; readonly qty: number; readonly bonus: boolean }
  | { readonly ok: false; readonly reason: 'not-ready' | 'bag-full' };

/**
 * Takes the product: an egg, milk or wool. Well-loved animals (BONUS_FRIENDSHIP hearts or
 * more) sometimes give two. `roll` is a random number 0..1.
 */
export function collect(
  state: AnimalsState,
  id: number,
  inventory: InventoryState,
  roll: number,
): CollectResult {
  const a = state.animals.get(id);
  if (!a || !a.ready) return { ok: false, reason: 'not-ready' };
  const item = ANIMALS[a.kind].product;
  if (spaceFor(inventory, item) < 1) return { ok: false, reason: 'bag-full' };
  const bonus = a.friendship >= BONUS_FRIENDSHIP && roll < 0.2 + (a.friendship - 3) * 0.1;
  const qty = addItem(inventory, item, bonus ? 2 : 1);
  a.ready = false;
  a.produce = 0;
  a.egg = null;
  return { ok: true, item, qty, bonus: bonus && qty === 2 };
}

/** Petting, once a day: half a heart. */
export function pet(state: AnimalsState, id: number, day: number): boolean {
  const a = state.animals.get(id);
  if (!a || a.pettedDay === day) return false;
  a.pettedDay = day;
  a.friendship = Math.min(MAX_FRIENDSHIP, a.friendship + 0.5);
  return true;
}

/**
 * Feeding, once a day, takes one wheat: half a heart, and the next product comes twice as
 * fast (half of what's left).
 */
export function feed(
  state: AnimalsState,
  id: number,
  day: number,
  inventory: InventoryState,
): boolean {
  const a = state.animals.get(id);
  if (!a || a.fedDay === day || countItem(inventory, FEED_ITEM) < 1) return false;
  removeItem(inventory, FEED_ITEM, 1);
  a.fedDay = day;
  a.friendship = Math.min(MAX_FRIENDSHIP, a.friendship + 0.5);
  if (!a.ready) {
    const total = ANIMALS[a.kind].produceSeconds;
    a.produce += (total - a.produce) / 2;
  }
  return true;
}

/** Whole and half hearts, for display. */
export const hearts = (a: AnimalState): number => Math.round(a.friendship * 2) / 2;
