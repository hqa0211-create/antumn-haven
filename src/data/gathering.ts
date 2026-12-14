import type { ItemId, ToolId } from './items';

/**
 * Gathering node definitions: what tool each node needs, how many hits it takes, what it drops
 * and when it comes back. Data only; rules are in `gameplay/gathering/gathering.system.ts`.
 */

export type NodeKind = 'tree' | 'rock' | 'branch' | 'berryBush';

export interface DropDef {
  readonly item: ItemId;
  readonly min: number;
  readonly max: number;
}

export interface NodeDef {
  readonly kind: NodeKind;
  /** Tool needed, or null for bare hands. */
  readonly tool: ToolId | null;
  /** Action verb shown on the interaction button. */
  readonly verb: string;
  /** Dropped on every successful hit. */
  readonly perHit: readonly DropDef[];
  /** Dropped when the node is used up. */
  readonly onDeplete: readonly DropDef[];
  /**
   * Seconds of play time until the node returns, or null for never (felled trees leave a
   * stump; regrowth arrives with the time & seasons module).
   */
  readonly respawnSeconds: number | null;
  /** Extra reach beyond the node's radius, in metres. */
  readonly reach: number;
}

export const NODE_DEFS: Readonly<Record<NodeKind, NodeDef>> = {
  tree: {
    kind: 'tree',
    tool: 'axe',
    verb: 'Chop',
    perHit: [],
    onDeplete: [
      { item: 'wood', min: 3, max: 5 },
      { item: 'branch', min: 0, max: 2 },
    ],
    respawnSeconds: null,
    reach: 1.0,
  },
  rock: {
    kind: 'rock',
    tool: 'pickaxe',
    verb: 'Mine',
    perHit: [{ item: 'stone', min: 1, max: 1 }],
    onDeplete: [{ item: 'stone', min: 1, max: 2 }],
    respawnSeconds: 600,
    reach: 0.9,
  },
  branch: {
    kind: 'branch',
    tool: null,
    verb: 'Pick up',
    perHit: [],
    onDeplete: [{ item: 'branch', min: 1, max: 2 }],
    respawnSeconds: 300,
    reach: 1.0,
  },
  berryBush: {
    kind: 'berryBush',
    tool: null,
    verb: 'Pick berries',
    perHit: [],
    onDeplete: [{ item: 'berries', min: 2, max: 4 }],
    respawnSeconds: 240,
    reach: 0.9,
  },
};

/** Hits a node takes, from its size (scatter scale). */
export function nodeHitPoints(kind: NodeKind, scale: number): number {
  switch (kind) {
    case 'tree':
      return 3 + Math.round(scale * 1.6); // 4–6 chops
    case 'rock':
      return 2 + Math.round(scale * 2); // 3–5 strikes
    default:
      return 1;
  }
}
