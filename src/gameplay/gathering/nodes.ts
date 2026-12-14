import { NODE_DEFS, type NodeKind, nodeHitPoints } from '../../data/gathering';
import { MAX_WALK_HEIGHT } from '../../world/layout/valley';
import {
  type Instance,
  isBerryBush,
  rockRadius,
  treeRadius,
  type ValleyScatter,
} from '../../world/scatter';

/**
 * Gathering nodes: the trees, rocks, branches and berry bushes the player can work, derived
 * deterministically from the valley scatter. Ids come from positions, so they stay stable even
 * if the scatter order changes, and saves keep pointing at the same tree.
 */

export interface GatherNode {
  readonly id: string;
  readonly kind: NodeKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Footprint radius (trunk, boulder, bush), metres. */
  readonly radius: number;
  /** Reach beyond the radius from which the player can work it. */
  readonly reach: number;
  readonly maxHp: number;
  /** The scatter instance it was made from (the renderer looks its instances up by this). */
  readonly source: Instance;
}

const PREFIX: Record<NodeKind, string> = { tree: 't', rock: 'r', branch: 'b', berryBush: 'y' };

export const nodeId = (kind: NodeKind, x: number, z: number): string =>
  `${PREFIX[kind]}${Math.round(x * 100)}_${Math.round(z * 100)}`;

/** Trees on the rim hills are out of reach; the glade's golden heart tree is sacred. */
export const isChoppable = (t: Instance): boolean => t.y <= MAX_WALK_HEIGHT + 1 && t.variant !== 3;
/** The glade's gate boulders are landmarks, not quarry. */
export const isMineable = (r: Instance): boolean => r.scale < 1.8;

export function buildGatherNodes(scatter: ValleyScatter): GatherNode[] {
  const nodes: GatherNode[] = [];
  const add = (kind: NodeKind, src: Instance, radius: number): void => {
    nodes.push({
      id: nodeId(kind, src.x, src.z),
      kind,
      x: src.x,
      y: src.y,
      z: src.z,
      radius,
      reach: NODE_DEFS[kind].reach,
      maxHp: nodeHitPoints(kind, src.scale),
      source: src,
    });
  };
  for (const t of scatter.trees) if (isChoppable(t)) add('tree', t, treeRadius(t));
  for (const r of scatter.rocks) if (isMineable(r)) add('rock', r, rockRadius(r));
  for (const b of scatter.branches) add('branch', b, 0.35);
  for (const b of scatter.bushes) if (isBerryBush(b)) add('berryBush', b, 0.5 * b.scale);
  return nodes;
}

/** Spatial hash for nearby-node queries. */
export class NodeIndex {
  private readonly cells = new Map<number, GatherNode[]>();
  readonly byId = new Map<string, GatherNode>();
  private static readonly CELL = 4;

  constructor(nodes: readonly GatherNode[]) {
    for (const n of nodes) {
      this.byId.set(n.id, n);
      const k = NodeIndex.key(Math.floor(n.x / NodeIndex.CELL), Math.floor(n.z / NodeIndex.CELL));
      let list = this.cells.get(k);
      if (!list) this.cells.set(k, (list = []));
      list.push(n);
    }
  }

  private static key(ix: number, iz: number): number {
    return (ix + 1024) * 4096 + (iz + 1024);
  }

  /** Nodes whose centre lies within `r` of (x, z). */
  near(x: number, z: number, r: number, out: GatherNode[] = []): GatherNode[] {
    out.length = 0;
    const C = NodeIndex.CELL;
    for (let ix = Math.floor((x - r) / C); ix <= Math.floor((x + r) / C); ix++) {
      for (let iz = Math.floor((z - r) / C); iz <= Math.floor((z + r) / C); iz++) {
        for (const n of this.cells.get(NodeIndex.key(ix, iz)) ?? []) {
          if (Math.hypot(n.x - x, n.z - z) <= r) out.push(n);
        }
      }
    }
    return out;
  }
}
