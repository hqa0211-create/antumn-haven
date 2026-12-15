import { createGatheringState, type GatheringState } from './gathering.state';
import type { GatherNode } from './nodes';

/** Saved form: [id, hp, depletedAt] per touched node. */
export type GatheringSave = [string, number, number | null][];

export function serializeGathering(state: GatheringState): GatheringSave {
  return [...state.nodes].map(([id, s]) => [id, s.hp, s.depletedAt]);
}

/** Restores state, ignoring nodes that no longer exist and repairing inconsistent entries. */
export function deserializeGathering(
  data: unknown,
  byId: ReadonlyMap<string, GatherNode>,
): GatheringState {
  const state = createGatheringState();
  if (!Array.isArray(data)) return state;
  for (const raw of data) {
    if (!Array.isArray(raw)) continue;
    const [id, hp, at] = raw as unknown[];
    if (typeof id !== 'string' || typeof hp !== 'number' || !Number.isFinite(hp)) continue;
    const node = byId.get(id);
    if (!node) continue;
    const h = Math.max(0, Math.min(Math.floor(hp), node.maxHp));
    if (h === node.maxHp) continue;
    const depletedAt = h === 0 ? (typeof at === 'number' && Number.isFinite(at) ? at : 0) : null;
    state.nodes.set(id, { hp: h, depletedAt });
  }
  return state;
}
