import { clamp } from '../../core/math';
import {
  FIGHT,
  FISH,
  FISH_IDS,
  type FishId,
  MAX_STRAIN,
  RARITY_WEIGHT,
  type Rarity,
} from '../../data/fish';
import type { FishingState } from './fishing.state';
import type { WaterHit } from './waters';

/** Pure fishing rules: which fish bites, how big it is, the catch meter, the journal. */

export type Random = () => number;

/** The species that live in this water. */
export function speciesIn(water: WaterHit): FishId[] {
  return FISH_IDS.filter((id) => {
    const h = FISH[id].habitat;
    if (water.body === 'river') return h === 'river';
    return h === 'lake' || (h === 'deepLake' && water.deep);
  });
}

/** Picks the fish that bites. Deep water makes rare fish a little likelier. */
export function pickFish(water: WaterHit, random: Random): FishId {
  const pool = speciesIn(water);
  const weight = (id: FishId): number => {
    const r = FISH[id].rarity;
    const boost = water.deep && (r === 'rare' || r === 'legendary') ? 1.6 : 1;
    return RARITY_WEIGHT[r] * boost;
  };
  const total = pool.reduce((sum, id) => sum + weight(id), 0);
  let roll = random() * total;
  for (const id of pool) {
    roll -= weight(id);
    if (roll < 0) return id;
  }
  return pool[pool.length - 1]!;
}

/** Size in cm, skewed toward the small end (big ones are a treat). */
export function rollSize(id: FishId, random: Random): number {
  const [min, max] = FISH[id].size;
  return Math.round(min + (max - min) * Math.pow(random(), 1.7));
}

export const rarityOf = (id: FishId): Rarity => FISH[id].rarity;

// ---------------------------------------------------------------- the catch meter

/**
 * The catch is a timing game: a marker sweeps back and forth across the meter, and each tap
 * while it is inside the green zone reels the fish in a little. Taps outside strain the line;
 * too much strain (or too long without a good pull) and the fish gets away. Rarer fish need
 * more pulls, have a narrower zone, a faster marker, and a zone that wanders.
 */
export interface Meter {
  readonly fish: FishId;
  /** Seconds since the fight began. */
  t: number;
  /** The zone's resting centre (0–1); it wanders around this for rarer fish. */
  base: number;
  readonly width: number;
  speed: number;
  readonly drift: number;
  /** Random phase so every fight wanders differently. */
  readonly phase: number;
  progress: number;
  readonly pulls: number;
  strain: number;
  /** Seconds since the last good pull. */
  sinceHit: number;
}

/** Without a good pull for this long, the fish slips away. */
export const FIGHT_PATIENCE = 8;

export function createMeter(fish: FishId, random: Random): Meter {
  const f = FIGHT[FISH[fish].rarity];
  return {
    fish,
    t: 0,
    base: 0.5,
    width: f.zone,
    speed: f.speed,
    drift: f.drift,
    phase: random() * Math.PI * 2,
    progress: 0,
    pulls: f.pulls,
    strain: 0,
    sinceHit: 0,
  };
}

/** Marker position (0–1): sweeps back and forth. */
export function markerAt(m: Meter): number {
  const u = (m.t * m.speed) % 2;
  return u < 1 ? u : 2 - u;
}

/** Centre of the green zone right now. */
export function zoneCenter(m: Meter): number {
  const wander = m.drift * Math.sin(m.t * 1.6 + m.phase);
  return clamp(m.base + wander, m.width / 2, 1 - m.width / 2);
}

export type PullResult = 'perfect' | 'hit' | 'miss';

/** Judges a tap at the current moment and updates the meter. */
export function pull(m: Meter, random: Random): PullResult {
  const off = Math.abs(markerAt(m) - zoneCenter(m));
  if (off > m.width / 2) {
    m.strain++;
    return 'miss';
  }
  m.progress++;
  m.sinceHit = 0;
  // Each pull, the fish fights a bit harder; wandering fish also dart somewhere new.
  m.speed *= 1.07;
  if (m.drift > 0) {
    const margin = m.width / 2 + m.drift;
    m.base = margin + random() * Math.max(0, 1 - margin * 2);
  }
  return off <= m.width * 0.18 ? 'perfect' : 'hit';
}

export function advanceMeter(m: Meter, dt: number): void {
  m.t += dt;
  m.sinceHit += dt;
}

export const isLanded = (m: Meter): boolean => m.progress >= m.pulls;
export const hasEscaped = (m: Meter): boolean =>
  m.strain >= MAX_STRAIN || m.sinceHit >= FIGHT_PATIENCE;

// ---------------------------------------------------------------- journal

export interface JournalUpdate {
  readonly isNew: boolean;
  readonly isBest: boolean;
  readonly caught: number;
  readonly best: number;
}

export function recordCatch(state: FishingState, fish: FishId, size: number): JournalUpdate {
  const prev = state.journal.get(fish);
  const entry = prev
    ? { caught: prev.caught + 1, best: Math.max(prev.best, size) }
    : { caught: 1, best: size };
  state.journal.set(fish, entry);
  return {
    isNew: !prev,
    isBest: !!prev && size > prev.best,
    caught: entry.caught,
    best: entry.best,
  };
}

/** Species caught at least once. */
export const discovered = (state: FishingState): number => state.journal.size;
