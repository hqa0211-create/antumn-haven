/**
 * Fish species: where they live, how rare they are, how big they get, how hard they fight and
 * how they look (colours for the 3D model and the journal icon). Data only.
 */

export type FishId =
  | 'perch'
  | 'bluegill'
  | 'catfish'
  | 'pike'
  | 'goldenKoi'
  | 'brookTrout'
  | 'chub'
  | 'rainbowTrout'
  | 'salmon';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';
/** Where a fish can be caught. 'deepLake' = lake water at least DEEP_WATER deep. */
export type Habitat = 'lake' | 'deepLake' | 'river';
export type WaterBody = 'lake' | 'river';

/** Lake water deeper than this (m) counts as deep (the dock end, the middle of the lake). */
export const DEEP_WATER = 1.2;

export interface FishLook {
  readonly body: number;
  readonly belly: number;
  readonly fin: number;
  /** Markings on the back half of the body. */
  readonly pattern: 'plain' | 'bars' | 'spots' | 'stripe' | 'shine';
  readonly accent: number;
  /** Body height / length (pike are slim, bluegill round). */
  readonly depth: number;
}

export interface FishDef {
  readonly id: FishId;
  readonly name: string;
  readonly rarity: Rarity;
  readonly habitat: Habitat;
  /** Size range in cm. */
  readonly size: readonly [number, number];
  readonly description: string;
  readonly look: FishLook;
}

/**
 * The catch mechanic per rarity: successful pulls needed, width of the green zone (fraction of
 * the meter), marker speed (meter widths per second), whether the zone wanders, and the time
 * to react to a bite.
 */
export interface FightDef {
  readonly pulls: number;
  readonly zone: number;
  readonly speed: number;
  readonly drift: number;
  readonly biteWindow: number;
}

export const FIGHT: Readonly<Record<Rarity, FightDef>> = {
  common: { pulls: 3, zone: 0.3, speed: 0.75, drift: 0, biteWindow: 1.2 },
  uncommon: { pulls: 4, zone: 0.24, speed: 0.95, drift: 0.12, biteWindow: 1.05 },
  rare: { pulls: 5, zone: 0.19, speed: 1.15, drift: 0.2, biteWindow: 0.95 },
  legendary: { pulls: 6, zone: 0.15, speed: 1.35, drift: 0.28, biteWindow: 0.85 },
};

/** Misses before the line slips and the fish escapes. */
export const MAX_STRAIN = 3;

/** Relative chance of each rarity on a bite. */
export const RARITY_WEIGHT: Readonly<Record<Rarity, number>> = {
  common: 60,
  uncommon: 26,
  rare: 11,
  legendary: 3,
};

export const RARITY_NAMES: Readonly<Record<Rarity, string>> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  legendary: 'Legendary',
};

export const FISH: Readonly<Record<FishId, FishDef>> = {
  perch: {
    id: 'perch',
    name: 'Perch',
    rarity: 'common',
    habitat: 'lake',
    size: [15, 32],
    description: 'A striped lake fish that bites all day long.',
    look: {
      body: 0x9aa64a,
      belly: 0xe9dfa0,
      fin: 0xe0702c,
      pattern: 'bars',
      accent: 0x4c5a24,
      depth: 0.36,
    },
  },
  bluegill: {
    id: 'bluegill',
    name: 'Bluegill',
    rarity: 'common',
    habitat: 'lake',
    size: [12, 24],
    description: 'Round and feisty, with a blue-black ear flap.',
    look: {
      body: 0x6d8f7a,
      belly: 0xf0a64a,
      fin: 0x47607a,
      pattern: 'bars',
      accent: 0x3e5a6e,
      depth: 0.5,
    },
  },
  catfish: {
    id: 'catfish',
    name: 'Whiskered Catfish',
    rarity: 'uncommon',
    habitat: 'lake',
    size: [35, 85],
    description: 'Grumbles along the muddy bottom. Look at those whiskers.',
    look: {
      body: 0x6a6258,
      belly: 0xd8cdb6,
      fin: 0x4e4740,
      pattern: 'spots',
      accent: 0x463f37,
      depth: 0.28,
    },
  },
  pike: {
    id: 'pike',
    name: 'Northern Pike',
    rarity: 'rare',
    habitat: 'lake',
    size: [50, 115],
    description: 'A long, toothy hunter lurking in the reeds.',
    look: {
      body: 0x5f7a3a,
      belly: 0xe6e2bf,
      fin: 0xb8622e,
      pattern: 'spots',
      accent: 0xd9d79a,
      depth: 0.22,
    },
  },
  goldenKoi: {
    id: 'goldenKoi',
    name: 'Golden Koi',
    rarity: 'legendary',
    habitat: 'deepLake',
    size: [40, 75],
    description: 'They say it only rises from the deepest water when the maples turn.',
    look: {
      body: 0xf2b632,
      belly: 0xfff1c2,
      fin: 0xf6d26e,
      pattern: 'shine',
      accent: 0xd9531e,
      depth: 0.34,
    },
  },
  brookTrout: {
    id: 'brookTrout',
    name: 'Brook Trout',
    rarity: 'common',
    habitat: 'river',
    size: [18, 38],
    description: 'Speckled and quick, loves cold running water.',
    look: {
      body: 0x55704a,
      belly: 0xe87a3a,
      fin: 0xd9622b,
      pattern: 'spots',
      accent: 0xf2d27a,
      depth: 0.3,
    },
  },
  chub: {
    id: 'chub',
    name: 'River Chub',
    rarity: 'common',
    habitat: 'river',
    size: [20, 42],
    description: 'A big-scaled river fish that eats almost anything.',
    look: {
      body: 0x7d8a8c,
      belly: 0xeae6da,
      fin: 0xc8705a,
      pattern: 'plain',
      accent: 0x5e6a6c,
      depth: 0.32,
    },
  },
  rainbowTrout: {
    id: 'rainbowTrout',
    name: 'Rainbow Trout',
    rarity: 'uncommon',
    habitat: 'river',
    size: [25, 62],
    description: 'A pink stripe shimmers along its side as it leaps.',
    look: {
      body: 0x6f8a70,
      belly: 0xf4ece0,
      fin: 0x8a9a7a,
      pattern: 'stripe',
      accent: 0xe5799a,
      depth: 0.3,
    },
  },
  salmon: {
    id: 'salmon',
    name: 'Autumn Salmon',
    rarity: 'rare',
    habitat: 'river',
    size: [50, 95],
    description: 'Fights its way upriver every autumn, flushed red.',
    look: {
      body: 0xb8432e,
      belly: 0xf0c7a8,
      fin: 0x6e3a2a,
      pattern: 'plain',
      accent: 0x5e8a5a,
      depth: 0.3,
    },
  },
};

export const FISH_IDS = Object.keys(FISH) as FishId[];

export const isFishId = (v: unknown): v is FishId =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(FISH, v);

export const HABITAT_NAMES: Readonly<Record<Habitat, string>> = {
  lake: 'Lake',
  deepLake: 'Deep lake water',
  river: 'River fishing spots',
};
