import type { ProductId } from './items';

/**
 * Farm animals: how they look after themselves (speeds, how often they produce), what they give
 * and how the player interacts with them. Data only.
 */

export type AnimalKind = 'chicken' | 'cow' | 'sheep' | 'duck';

export interface AnimalDef {
  readonly kind: AnimalKind;
  readonly name: string;
  readonly product: ProductId;
  /** The action button's verb when the product is ready. */
  readonly collectVerb: string;
  /** Laid on the ground (eggs) rather than taken from the animal (milk, wool). */
  readonly lays: boolean;
  /** Seconds of play between products (feeding halves what's left). */
  readonly produceSeconds: number;
  /** Walking speed (m/s). */
  readonly speed: number;
  /** Body radius, for spacing and for the player to bump into. */
  readonly radius: number;
  /** Whether the player is pushed aside by it (big animals). */
  readonly solid: boolean;
  /** How far away the player can reach it. */
  readonly reach: number;
  /** Selling price of its product at the market. */
  readonly productPrice: number;
  readonly sound: 'cluck' | 'moo' | 'baa' | 'quack';
  /** Names given to animals of this kind, in order. */
  readonly names: readonly string[];
}

export const ANIMALS: Readonly<Record<AnimalKind, AnimalDef>> = {
  chicken: {
    kind: 'chicken',
    name: 'Chicken',
    product: 'egg',
    collectVerb: 'Pick up egg',
    lays: true,
    produceSeconds: 240,
    speed: 1.1,
    radius: 0.3,
    solid: false,
    reach: 1.6,
    productPrice: 12,
    sound: 'cluck',
    names: ['Nutmeg', 'Hazel', 'Pip', 'Clementine', 'Poppy', 'Saffron', 'Dot', 'Ginger', 'Olive'],
  },
  cow: {
    kind: 'cow',
    name: 'Cow',
    product: 'milk',
    collectVerb: 'Milk',
    lays: false,
    produceSeconds: 420,
    speed: 0.9,
    radius: 0.85,
    solid: true,
    reach: 2.2,
    productPrice: 28,
    sound: 'moo',
    names: ['Clover', 'Maple', 'Buttercup'],
  },
  sheep: {
    kind: 'sheep',
    name: 'Sheep',
    product: 'wool',
    collectVerb: 'Shear',
    lays: false,
    produceSeconds: 540,
    speed: 1,
    radius: 0.6,
    solid: true,
    reach: 1.9,
    productPrice: 34,
    sound: 'baa',
    names: ['Pebble', 'Biscuit', 'Juniper', 'Fern'],
  },
  duck: {
    kind: 'duck',
    name: 'Duck',
    product: 'duckEgg',
    collectVerb: 'Pick up egg',
    lays: true,
    produceSeconds: 300,
    speed: 0.7,
    radius: 0.3,
    solid: false,
    reach: 1.6,
    productPrice: 18,
    sound: 'quack',
    names: ['Puddle', 'Waddles', 'Lily', 'Reed'],
  },
};

export const ANIMAL_KINDS = Object.keys(ANIMALS) as AnimalKind[];

export const isAnimalKind = (v: unknown): v is AnimalKind =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(ANIMALS, v);

/** Hearts of friendship: petting and feeding raise it (0..MAX_FRIENDSHIP). */
export const MAX_FRIENDSHIP = 5;
/** From this many hearts, an animal sometimes gives a double product. */
export const BONUS_FRIENDSHIP = 3;
/** Chickens each built coop can house (the starter coop too). */
export const CHICKENS_PER_COOP = 4;
/** What feeding an animal takes from the satchel. */
export const FEED_ITEM = 'wheat' as const;
