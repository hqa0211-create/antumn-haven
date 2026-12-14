import { NODE_DEFS, type NodeKind } from '../../data/gathering';
import type { ItemId, ToolId } from '../../data/items';
import { pickTarget } from '../../interaction/targeting';
import { addItem, hasItem, spaceFor } from '../inventory/inventory.system';
import type { InventoryState } from '../inventory/inventory.state';
import type { GatheringState } from './gathering.state';
import { type Drop, hitNode, hpOf, isAvailable, respawnDue } from './gathering.system';
import { type GatherNode, NodeIndex } from './nodes';

/**
 * Runs gathering for the player: picks the node in front of them, plays out each action
 * (wind-up → impact → recovery), applies hits, fills the inventory and brings nodes back.
 * No Three.js: the view reacts to the events, and the collision world is updated through a
 * small interface.
 */

export type ActionKind = 'chop' | 'mine' | 'gather';

export interface ActionTiming {
  /** Seconds for the whole action. */
  readonly duration: number;
  /** Seconds until the tool connects. */
  readonly impact: number;
}

export const ACTION_TIMING: Readonly<Record<ActionKind, ActionTiming>> = {
  chop: { duration: 0.72, impact: 0.42 },
  mine: { duration: 0.78, impact: 0.46 },
  gather: { duration: 0.56, impact: 0.3 },
};

export const actionFor = (kind: NodeKind): ActionKind =>
  kind === 'tree' ? 'chop' : kind === 'rock' ? 'mine' : 'gather';

export type DenyReason = 'wrong-tool' | 'inventory-full';

export interface GatheringEvents {
  /** An action starts (play the animation and a whoosh). */
  readonly onAction?: (node: GatherNode, action: ActionKind, tool: ToolId | null) => void;
  /** The tool connects. `added` = what actually went into the inventory. */
  readonly onImpact?: (
    node: GatherNode,
    hp: number,
    depleted: boolean,
    added: readonly Drop[],
    lost: readonly Drop[],
  ) => void;
  readonly onDenied?: (node: GatherNode, reason: DenyReason) => void;
  readonly onRespawn?: (node: GatherNode) => void;
}

/** What the controller needs from the player. */
export interface GatheringActor {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  faceToward(x: number, z: number): void;
}

/** What the controller needs from the collision world. */
export interface GatheringCollision {
  setEnabled(tag: object, enabled: boolean): boolean;
  addCircle(x: number, z: number, r: number, tag?: object): void;
}

export interface GatheringInput {
  /** Action button / key held down. */
  readonly held: boolean;
  /** Player is steering (joystick or keys): cancels a wind-up and auto-work. */
  readonly steering: boolean;
}

const TOOLS: readonly ToolId[] = ['axe', 'pickaxe'];

/** The item that tells whether there is room for a node's loot. */
const primaryItem = (kind: NodeKind): ItemId => {
  const d = NODE_DEFS[kind];
  return (d.perHit[0] ?? d.onDeplete[0])!.item;
};

export class GatheringController {
  readonly index: NodeIndex;
  /** The node the action button would work right now. */
  target: GatherNode | null = null;
  /** The action in progress. */
  active: { node: GatherNode; action: ActionKind; t: number; hit: boolean } | null = null;
  /** A node the player tapped: walk there and keep working it until done. */
  autoNode: GatherNode | null = null;
  /** Bumped whenever inventory or node state changes (for autosave and UI). */
  revision = 0;

  private queued = false;
  private denyCooldown = 0;
  private respawnTimer = 0;
  private retarget = 0;
  private readonly near: GatherNode[] = [];
  private readonly stumps = new Map<string, object>();

  constructor(
    nodes: readonly GatherNode[],
    readonly state: GatheringState,
    readonly inventory: InventoryState,
    private readonly actor: GatheringActor,
    private readonly collision: GatheringCollision,
    private readonly events: GatheringEvents = {},
  ) {
    this.index = new NodeIndex(nodes);
    // Apply loaded state to the collision world.
    for (const [id, s] of state.nodes) {
      const node = this.index.byId.get(id);
      if (node && s.hp === 0) this.deplete(node);
    }
  }

  get busy(): boolean {
    return this.active !== null;
  }

  ownedTools(): Set<ToolId> {
    return new Set(TOOLS.filter((t) => hasItem(this.inventory, t)));
  }

  /** A single press of the action button (also queued if pressed mid-swing). */
  press(): void {
    this.queued = true;
  }

  /** Walk-and-work: the player tapped a node. Returns false if it can't be worked. */
  setAutoNode(node: GatherNode | null): boolean {
    if (node && !isAvailable(this.state, node)) return false;
    this.autoNode = node;
    return true;
  }

  /** Where to stand to work `node`, on the side facing (fromX, fromZ). */
  approachPoint(node: GatherNode, fromX: number, fromZ: number): { x: number; z: number } {
    let dx = fromX - node.x;
    let dz = fromZ - node.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const stand = node.radius + Math.min(0.55, node.reach * 0.6);
    return { x: node.x + dx * stand, z: node.z + dz * stand };
  }

  inReach(node: GatherNode): boolean {
    return Math.hypot(node.x - this.actor.x, node.z - this.actor.z) - node.radius <= node.reach;
  }

  step(dt: number, now: number, input: GatheringInput): void {
    this.denyCooldown = Math.max(0, this.denyCooldown - dt);

    // Respawns (checked once a second).
    this.respawnTimer += dt;
    if (this.respawnTimer >= 1) {
      this.respawnTimer = 0;
      const back = respawnDue(
        this.state,
        this.index.byId,
        now,
        (n) => Math.hypot(n.x - this.actor.x, n.z - this.actor.z) > n.radius + 0.9,
      );
      for (const n of back) {
        if (n.kind === 'rock') this.collision.setEnabled(n.source, true);
        this.revision++;
        this.events.onRespawn?.(n);
      }
    }

    if (input.steering) {
      this.autoNode = null;
      // Moving away cancels a wind-up, but a swing that already connected finishes.
      if (this.active && !this.active.hit) this.active = null;
    }

    if (this.active) {
      const a = this.active;
      const timing = ACTION_TIMING[a.action];
      a.t += dt;
      this.actor.faceToward(a.node.x, a.node.z);
      if (!a.hit && a.t >= timing.impact) {
        a.hit = true;
        this.impact(a.node, now);
      }
      if (a.t < timing.duration) return;
      this.active = null;
    }

    if (this.autoNode && !isAvailable(this.state, this.autoNode)) this.autoNode = null;

    this.retarget -= dt;
    if (this.retarget <= 0 || (this.target && !isAvailable(this.state, this.target))) {
      this.retarget = 0.1;
      this.target = this.findTarget();
    }

    const work =
      this.autoNode && this.inReach(this.autoNode)
        ? this.autoNode
        : (input.held || this.queued) && this.target
          ? this.target
          : null;
    this.queued = false;
    if (work) this.start(work);
  }

  private findTarget(): GatherNode | null {
    const { x, z, yaw } = this.actor;
    const near = this.index.near(x, z, 3.2, this.near);
    return pickTarget(
      x,
      z,
      yaw,
      near.filter((n) => isAvailable(this.state, n)),
    );
  }

  private start(node: GatherNode): void {
    const def = NODE_DEFS[node.kind];
    if (def.tool && !hasItem(this.inventory, def.tool)) return this.deny(node, 'wrong-tool');
    if (spaceFor(this.inventory, primaryItem(node.kind)) === 0)
      return this.deny(node, 'inventory-full');
    const action = actionFor(node.kind);
    this.active = { node, action, t: 0, hit: false };
    this.actor.faceToward(node.x, node.z);
    this.events.onAction?.(node, action, def.tool);
  }

  private deny(node: GatherNode, reason: DenyReason): void {
    this.autoNode = null;
    if (this.denyCooldown > 0) return;
    this.denyCooldown = 1.2;
    this.events.onDenied?.(node, reason);
  }

  private impact(node: GatherNode, now: number): void {
    const res = hitNode(this.state, node, this.ownedTools(), now);
    if (!res.ok) return;
    const added: Drop[] = [];
    const lost: Drop[] = [];
    for (const d of res.drops) {
      const n = addItem(this.inventory, d.item, d.qty);
      if (n > 0) added.push({ item: d.item, qty: n });
      if (n < d.qty) lost.push({ item: d.item, qty: d.qty - n });
    }
    if (res.depleted) this.deplete(node);
    this.revision++;
    this.events.onImpact?.(node, res.hp, res.depleted, added, lost);
  }

  /** Collision for a used-up node: trees become stumps, rocks vanish. */
  private deplete(node: GatherNode): void {
    if (node.kind === 'tree') {
      this.collision.setEnabled(node.source, false);
      let tag = this.stumps.get(node.id);
      if (!tag) {
        tag = {};
        this.stumps.set(node.id, tag);
        this.collision.addCircle(node.x, node.z, Math.max(node.radius * 0.85, 0.25), tag);
      }
    } else if (node.kind === 'rock') {
      this.collision.setEnabled(node.source, false);
    }
  }

  /** Remaining hits on a node (for the UI). */
  hp(node: GatherNode): number {
    return hpOf(this.state, node);
  }
}
