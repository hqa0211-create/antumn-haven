/**
 * Gathering state: only nodes the player has touched are stored. A node that is missing from
 * the map is untouched (full health, present in the world).
 */
export interface NodeState {
  /** Hits left; 0 = used up. */
  hp: number;
  /** Play-time seconds when it was used up, or null while still standing. */
  depletedAt: number | null;
}

export interface GatheringState {
  readonly nodes: Map<string, NodeState>;
}

export const createGatheringState = (): GatheringState => ({ nodes: new Map() });
