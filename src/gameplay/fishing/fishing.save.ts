import { isFishId } from '../../data/fish';
import { createFishingState, type FishingState } from './fishing.state';

/** Journal entries as [fish, caught, best cm]. */
export interface FishingSave {
  readonly journal: readonly (readonly [string, number, number])[];
}

export function serializeFishing(state: FishingState): FishingSave {
  return { journal: [...state.journal].map(([id, e]) => [id, e.caught, e.best] as const) };
}

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

export function deserializeFishing(data: unknown): FishingState {
  const state = createFishingState();
  const journal = (data as { journal?: unknown } | null)?.journal;
  if (!Array.isArray(journal)) return state;
  for (const row of journal) {
    if (!Array.isArray(row)) continue;
    const [id, caught, best] = row as unknown[];
    if (!isFishId(id) || count(caught) === 0) continue;
    state.journal.set(id, { caught: count(caught), best: count(best) });
  }
  return state;
}
