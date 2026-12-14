import { createRng } from '../../core/rng';
import { type DropDef, NODE_DEFS } from '../../data/gathering';
import type { ItemId, ToolId } from '../../data/items';
import type { GatheringState } from './gathering.state';
import type { GatherNode } from './nodes';

/**
 * Gathering rules (no rendering, no inventory): hits, drops, depletion and respawn.
 * Drop amounts are seeded from the node id and the play clock, so they are reproducible.
 */

export interface Drop {
  readonly item: ItemId;
  readonly qty: number;
}

export type HitResult =
  | {
      readonly ok: true;
      readonly hp: number;
      readonly maxHp: number;
      readonly depleted: boolean;
      readonly drops: readonly Drop[];
    }
  | { readonly ok: false; readonly reason: 'wrong-tool' | 'depleted' };

export function hpOf(state: GatheringState, node: GatherNode): number {
  return state.nodes.get(node.id)?.hp ?? node.maxHp;
}

export function isAvailable(state: GatheringState, node: GatherNode): boolean {
  return hpOf(state, node) > 0;
}

/** The tool a node needs, or null for bare hands. */
export const requiredTool = (node: GatherNode): ToolId | null => NODE_DEFS[node.kind].tool;

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function roll(defs: readonly DropDef[], seed: number): Drop[] {
  const rng = createRng(seed);
  const out: Drop[] = [];
  for (const d of defs) {
    const qty = d.min + Math.floor(rng() * (d.max - d.min + 1));
    if (qty > 0) out.push({ item: d.item, qty });
  }
  return out;
}

/** One hit (chop, strike, pick) on a node with the tools the player owns. */
export function hitNode(
  state: GatheringState,
  node: GatherNode,
  tools: ReadonlySet<ToolId>,
  now: number,
): HitResult {
  const def = NODE_DEFS[node.kind];
  if (def.tool && !tools.has(def.tool)) return { ok: false, reason: 'wrong-tool' };
  const hp = hpOf(state, node);
  if (hp <= 0) return { ok: false, reason: 'depleted' };

  const next = hp - 1;
  const depleted = next === 0;
  state.nodes.set(node.id, { hp: next, depletedAt: depleted ? now : null });

  const seed = hashString(node.id) ^ Math.floor(now * 997) ^ (next * 7919);
  const drops = [...roll(def.perHit, seed), ...(depleted ? roll(def.onDeplete, seed + 1) : [])];
  return { ok: true, hp: next, maxHp: node.maxHp, depleted, drops: merge(drops) };
}

function merge(drops: Drop[]): Drop[] {
  const m = new Map<ItemId, number>();
  for (const d of drops) m.set(d.item, (m.get(d.item) ?? 0) + d.qty);
  return [...m].map(([item, qty]) => ({ item, qty }));
}

/**
 * Brings back used-up nodes whose respawn time has passed (and, if given, where `canRespawn`
 * agrees — e.g. the player is not standing on the spot). Returns the nodes that came back.
 */
export function respawnDue(
  state: GatheringState,
  byId: ReadonlyMap<string, GatherNode>,
  now: number,
  canRespawn: (node: GatherNode) => boolean = () => true,
): GatherNode[] {
  const back: GatherNode[] = [];
  for (const [id, s] of state.nodes) {
    const node = byId.get(id);
    if (!node) continue;
    const wait = NODE_DEFS[node.kind].respawnSeconds;
    if (s.depletedAt === null) continue; // still standing (maybe partly worked)
    if (wait === null || now - s.depletedAt < wait || !canRespawn(node)) continue;
    state.nodes.delete(id);
    back.push(node);
  }
  return back;
}
