import type { GameEvent } from '../../data/quests';
import { signal } from '@preact/signals';
import { type PerspectiveCamera, type Scene, Vector3 } from 'three';
import type { PlayerController } from '../../actors/player/PlayerController';
import type { PlayerModel } from '../../actors/player/PlayerModel';
import type { AudioManager } from '../../audio/AudioManager';
import type { CameraRig } from '../../camera/CameraRig';
import { NODE_DEFS, type NodeKind } from '../../data/gathering';
import { ITEMS, type ItemId, STARTING_ITEMS, type ToolId } from '../../data/items';
import { deserializeGathering, serializeGathering } from '../../gameplay/gathering/gathering.save';
import { createGatheringState } from '../../gameplay/gathering/gathering.state';
import { requiredTool } from '../../gameplay/gathering/gathering.system';
import { GatheringView } from '../../gameplay/gathering/gathering.view';
import {
  ACTION_TIMING,
  type DenyReason,
  GatheringController,
} from '../../gameplay/gathering/GatheringController';
import { buildGatherNodes, type GatherNode } from '../../gameplay/gathering/nodes';
import { deserializeInventory, serializeInventory } from '../../gameplay/inventory/inventory.save';
import { createInventory, type ItemStack } from '../../gameplay/inventory/inventory.state';
import { addItem, hasItem } from '../../gameplay/inventory/inventory.system';
import type { WorldMaterials } from '../../render/materials';
import type { SaveData } from '../../save/schema';
import type { CollisionWorld } from '../../world/collision';
import { Particles } from '../../world/effects/Particles';
import { WATER_LEVEL } from '../../world/layout/valley';
import type { ValleyScatter } from '../../world/scatter';
import type { Vegetation } from '../../world/vegetation/Vegetation';

/** What the action button shows. */
export interface TargetInfo {
  readonly id: string;
  readonly kind: NodeKind;
  readonly verb: string;
  readonly hp: number;
  readonly maxHp: number;
  /** Tool needed (null = hands). */
  readonly tool: ToolId | null;
  /** False if the player lacks the tool. */
  readonly ready: boolean;
}

/** A "+3 Wood" label floating up from where it was collected (screen px). */
export interface Pickup {
  readonly id: number;
  readonly item: ItemId;
  readonly qty: number;
  readonly x: number;
  readonly y: number;
}

export interface Notice {
  readonly id: number;
  readonly text: string;
}

export interface GatheringDeps {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly scatter: ValleyScatter;
  readonly vegetation: Vegetation;
  readonly materials: WorldMaterials;
  readonly collision: CollisionWorld;
  readonly player: PlayerController;
  readonly model: PlayerModel;
  readonly rig: CameraRig;
  readonly audio: AudioManager;
  readonly save: SaveData | null;
  /** Viewport size in CSS px (for pickup labels). */
  readonly viewport: () => { width: number; height: number };
  /** Reports what the player did (for quests and daily objectives). */
  readonly onEvent?: (e: GameEvent) => void;
}

const DENY_TEXT: Record<DenyReason, (node: GatherNode) => string> = {
  'wrong-tool': (n) => `You need ${NODE_DEFS[n.kind].tool === 'axe' ? 'an axe' : 'a pickaxe'}`,
  'inventory-full': () => 'Your bag is full',
};

const IMPACT_SOUND = { tree: 'chop', rock: 'stone', branch: 'twig', berryBush: 'berries' } as const;

/**
 * Gathering in the running game: connects the controller (rules) to the 3D view, particles,
 * sounds, camera shake, the HUD signals and the save file.
 */
export class GatheringFeature {
  readonly inventorySlots = signal<readonly (ItemStack | null)[]>([]);
  readonly target = signal<TargetInfo | null>(null);
  readonly pickups = signal<readonly Pickup[]>([]);
  readonly notice = signal<Notice | null>(null);

  readonly controller: GatheringController;
  readonly view: GatheringView;
  readonly particles: Particles;
  private readonly nodes: GatherNode[];
  private pickupId = 0;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly projected = new Vector3();
  private lastTargetKey = '';

  constructor(private readonly d: GatheringDeps) {
    this.nodes = buildGatherNodes(d.scatter);
    const byId = new Map(this.nodes.map((n) => [n.id, n]));
    const state = d.save ? deserializeGathering(d.save.gathering, byId) : createGatheringState();
    const inventory = d.save ? deserializeInventory(d.save.inventory) : createInventory();
    if (!d.save) for (const s of STARTING_ITEMS) addItem(inventory, s.item, s.qty);

    // Particles land on the ground, or on the water surface (splashes).
    this.particles = new Particles((x, z) =>
      Math.max(d.collision.groundHeight(x, z), WATER_LEVEL - 0.02),
    );
    d.scene.add(this.particles.mesh);
    this.view = new GatheringView(this.nodes, d.vegetation, d.materials, this.particles, {
      onTreeLanded: (_n, x, z) => {
        const dist = Math.hypot(x - d.player.x, z - d.player.z);
        d.audio.play('treeLand', Math.max(0.3, 1 - dist / 30));
        d.rig.shake(dist < 12 ? 0.55 : 0.25);
      },
    });
    this.view.applyState(state, byId);
    d.scene.add(this.view.group);

    this.controller = new GatheringController(this.nodes, state, inventory, d.player, d.collision, {
      onAction: (_node, action, tool) => {
        const t = ACTION_TIMING[action];
        d.model.playAction(action, t.duration, t.impact, tool);
        if (action !== 'gather') d.audio.play('swing');
      },
      onImpact: (node, _hp, depleted, added, lost) => this.onImpact(node, depleted, added, lost),
      onDenied: (node, reason) => {
        d.audio.play('deny');
        this.say(DENY_TEXT[reason](node));
      },
      onRespawn: (node) => {
        this.view.respawn(node);
        if (Math.hypot(node.x - d.player.x, node.z - d.player.z) < 14) d.audio.play('respawn');
      },
    });
    this.refreshInventory();
  }

  get revision(): number {
    return this.controller.revision;
  }

  step(dt: number, now: number, steering: boolean, held: boolean): void {
    const c = this.controller;
    // A tapped node the player could not reach (blocked path): give up.
    if (c.autoNode && !c.busy && !this.d.player.moveTarget && !c.inReach(c.autoNode))
      c.setAutoNode(null);
    c.step(dt, now, { held, steering });
  }

  /** Per display frame: effects, highlight ring, HUD target. */
  update(dt: number): void {
    this.view.update(dt);
    this.particles.update(dt);
    const c = this.controller;
    const node = c.autoNode ?? c.target;
    const ready = node ? this.hasToolFor(node) : false;
    this.view.highlight(c.busy ? null : node, ready);

    const t = c.target;
    const key = t ? `${t.id}:${c.hp(t)}:${this.hasToolFor(t)}` : '';
    if (key !== this.lastTargetKey) {
      this.lastTargetKey = key;
      this.target.value = t
        ? {
            id: t.id,
            kind: t.kind,
            verb: NODE_DEFS[t.kind].verb,
            hp: c.hp(t),
            maxHp: t.maxHp,
            tool: requiredTool(t),
            ready: this.hasToolFor(t),
          }
        : null;
    }
  }

  private hasToolFor(node: GatherNode): boolean {
    const tool = requiredTool(node);
    return !tool || hasItem(this.controller.inventory, tool);
  }

  /**
   * A tap at a screen ray: if it lands on (or right next to) a gathering node, walk there and
   * work it. Returns true if the tap was used.
   */
  handleTap(origin: Vector3, dir: Vector3, groundT: number | null): boolean {
    const c = this.controller;
    const p = this.d.player;
    const maxT = groundT ?? 120;
    let best: GatherNode | null = null;
    const pos = new Vector3();
    const near: GatherNode[] = [];
    // March along the ray; the first node whose rough shape contains a sample wins.
    for (let t = 0; t <= maxT + 0.6 && !best; t += 0.2) {
      pos.copy(origin).addScaledVector(dir, t);
      for (const n of c.index.near(pos.x, pos.z, 2.6, near)) {
        if (c.hp(n) === 0) continue;
        const { r, h } = tapShape(n);
        if (pos.y < n.y - 0.2 || pos.y > n.y + h) continue;
        if (Math.hypot(pos.x - n.x, pos.z - n.z) <= r) {
          best = n;
          break;
        }
      }
    }
    if (!best || Math.hypot(best.x - p.x, best.z - p.z) > 40) return false;
    c.setAutoNode(best);
    if (!c.inReach(best)) {
      const a = c.approachPoint(best, p.x, p.z);
      p.moveTo(a.x, a.z);
    } else {
      p.cancelMoveTo();
    }
    return true;
  }

  private onImpact(
    node: GatherNode,
    depleted: boolean,
    added: readonly { item: ItemId; qty: number }[],
    lost: readonly { item: ItemId; qty: number }[],
  ): void {
    const d = this.d;
    this.view.impact(node, this.controller.hp(node), depleted, d.player);
    d.audio.play(IMPACT_SOUND[node.kind]);
    if (node.kind === 'tree') {
      d.rig.shake(depleted ? 0.18 : 0.08);
      if (depleted) d.audio.play('treeCreak');
    } else if (node.kind === 'rock') {
      d.rig.shake(depleted ? 0.2 : 0.07);
      if (depleted) d.audio.play('stoneBreak');
    }
    for (const a of added) d.onEvent?.({ type: 'gather', item: a.item, qty: a.qty });
    if (added.length) {
      // Collection chime: right away for pickups, once the tree has come down for wood.
      setTimeout(() => d.audio.play('pickup'), node.kind === 'tree' ? 900 : 120);
      this.showPickups(node, added);
    }
    if (lost.length) this.say('Your bag is full');
    this.refreshInventory();
  }

  private showPickups(node: GatherNode, items: readonly { item: ItemId; qty: number }[]): void {
    this.showPickupsAt(
      new Vector3(node.x, node.y + (node.kind === 'tree' ? 1.6 : 0.9), node.z),
      items,
    );
  }

  /** "+3 Wood" labels rising from a world position (shared with other features). */
  showPickupsAt(world: Vector3, items: readonly { item: ItemId; qty: number }[]): void {
    const v = this.d.viewport();
    this.projected.copy(world);
    this.projected.project(this.d.camera);
    const x = (this.projected.x * 0.5 + 0.5) * v.width;
    const y = (-this.projected.y * 0.5 + 0.5) * v.height;
    const fresh: Pickup[] = items.map((it, i) => ({
      id: ++this.pickupId,
      item: it.item,
      qty: it.qty,
      x: x + (i - (items.length - 1) / 2) * 70,
      y: y - i * 6,
    }));
    this.pickups.value = [...this.pickups.value, ...fresh].slice(-8);
    const ids = new Set(fresh.map((f) => f.id));
    setTimeout(() => {
      this.pickups.value = this.pickups.value.filter((p) => !ids.has(p.id));
    }, 1400);
  }

  /** A short notice above the controls (shared with other features). */
  say(text: string): void {
    this.notice.value = { id: Date.now(), text };
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => (this.notice.value = null), 2200);
  }

  /** Publishes the inventory to the HUD (call after any change). */
  refreshInventory(): void {
    this.inventorySlots.value = this.controller.inventory.slots.map((s) => (s ? { ...s } : null));
  }

  /** The parts of the save file this feature owns. */
  serialize(): Pick<SaveData, 'inventory' | 'gathering'> {
    return {
      inventory: serializeInventory(this.controller.inventory),
      gathering: serializeGathering(this.controller.state),
    };
  }

  /** Item name for UI text. */
  static itemName(id: ItemId): string {
    return ITEMS[id].name;
  }

  dispose(): void {
    clearTimeout(this.noticeTimer);
    this.view.dispose();
    this.particles.dispose();
  }
}

/** Rough tappable shape of a node: radius and height above its base. */
function tapShape(n: GatherNode): { r: number; h: number } {
  const s = n.source.scale;
  switch (n.kind) {
    case 'tree':
      return { r: Math.max(0.9, 1.4 * s), h: 5 * s };
    case 'rock':
      return { r: 0.75 * s + 0.2, h: 1.1 * s };
    case 'berryBush':
      return { r: 0.8 * s, h: 1.2 * s };
    case 'branch':
      return { r: 0.7, h: 0.5 };
  }
}
