import type { FishId } from '../../data/fish';

/** One species in the fish journal. */
export interface JournalEntry {
  /** How many were caught. */
  caught: number;
  /** Biggest catch (cm). */
  best: number;
}

export interface FishingState {
  readonly journal: Map<FishId, JournalEntry>;
}

export const createFishingState = (): FishingState => ({ journal: new Map() });
