import { beforeAll, describe, expect, it } from 'vitest';
import { NODE_DEFS } from '@/data/gathering';
import type { ToolId } from '@/data/items';
import { deserializeGathering, serializeGathering } from '@/gameplay/gathering/gathering.save';
import { createGatheringState } from '@/gameplay/gathering/gathering.state';
import { hitNode, isAvailable, respawnDue } from '@/gameplay/gathering/gathering.system';
import {
  ACTION_TIMING,
  GatheringController,
  type GatheringActor,
} from '@/gameplay/gathering/GatheringController';
import { buildGatherNodes, type GatherNode } from '@/gameplay/gathering/nodes';
import { createInventory } from '@/gameplay/inventory/inventory.state';
import { addItem, countItem } from '@/gameplay/inventory/inventory.system';
import { scatterValley, type ValleyScatter } from '@/world/scatter';
import { Heightfield } from '@/world/terrain/heightfield';

let scatter: ValleyScatter;
let nodes: GatherNode[];
const byKind = (k: GatherNode['kind']) => nodes.filter((n) => n.kind === k);
const ALL_TOOLS = new Set<ToolId>(['axe', 'pickaxe']);

beforeAll(() => {
  scatter = scatterValley(new Heightfield());
  nodes = buildGatherNodes(scatter);
});

describe('gathering nodes', () => {
  it('cover all four kinds with unique, stable ids', () => {
    for (const k of ['tree', 'rock', 'branch', 'berryBush'] as const)
      expect(byKind(k).length).toBeGreaterThan(10);
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
    expect(buildGatherNodes(scatterValley(new Heightfield())).map((n) => n.id)).toEqual(
      nodes.map((n) => n.id),
    );
  });

  it('spare landmarks (golden glade tree, gate boulders)', () => {
    expect(scatter.trees.some((t) => t.variant === 3)).toBe(true);
    expect(nodes.some((n) => n.kind === 'tree' && n.source.variant === 3)).toBe(false);
    expect(byKind('rock').every((n) => n.source.scale < 1.8)).toBe(true);
  });

  it('trees need several chops, pickups one', () => {
    for (const t of byKind('tree')) expect(t.maxHp).toBeGreaterThanOrEqual(4);
    for (const r of byKind('rock')) expect(r.maxHp).toBeGreaterThanOrEqual(3);
    for (const b of byKind('branch')) expect(b.maxHp).toBe(1);
  });
});

describe('gathering rules', () => {
  it('needs the right tool', () => {
    const s = createGatheringState();
    const tree = byKind('tree')[0]!;
    expect(hitNode(s, tree, new Set(['pickaxe']), 0)).toEqual({ ok: false, reason: 'wrong-tool' });
    expect(hitNode(s, byKind('branch')[0]!, new Set(), 0).ok).toBe(true);
  });

  it('fells a tree after its hits and drops wood once', () => {
    const s = createGatheringState();
    const tree = byKind('tree')[0]!;
    let wood = 0;
    for (let i = 0; i < tree.maxHp; i++) {
      const r = hitNode(s, tree, ALL_TOOLS, 10 + i);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.depleted).toBe(i === tree.maxHp - 1);
        wood += r.drops.find((d) => d.item === 'wood')?.qty ?? 0;
      }
    }
    expect(wood).toBeGreaterThanOrEqual(3);
    expect(wood).toBeLessThanOrEqual(5);
    expect(isAvailable(s, tree)).toBe(false);
    expect(hitNode(s, tree, ALL_TOOLS, 20)).toEqual({ ok: false, reason: 'depleted' });
  });

  it('rocks give stone on every strike', () => {
    const s = createGatheringState();
    const rock = byKind('rock')[0]!;
    const r = hitNode(s, rock, ALL_TOOLS, 0);
    expect(r.ok && r.drops).toEqual([{ item: 'stone', qty: 1 }]);
  });

  it('stumps stay, rocks/branches/berries come back after their time', () => {
    const s = createGatheringState();
    const tree = byKind('tree')[0]!;
    const berry = byKind('berryBush')[0]!;
    for (let i = 0; i < tree.maxHp; i++) hitNode(s, tree, ALL_TOOLS, 0);
    hitNode(s, berry, ALL_TOOLS, 0);
    const ids = new Map(nodes.map((n) => [n.id, n]));
    expect(respawnDue(s, ids, 10)).toEqual([]);
    expect(respawnDue(s, ids, NODE_DEFS.berryBush.respawnSeconds!, () => false)).toEqual([]);
    expect(respawnDue(s, ids, NODE_DEFS.berryBush.respawnSeconds! + 1)).toEqual([berry]);
    expect(respawnDue(s, ids, 1e9)).toEqual([]);
    expect(isAvailable(s, tree)).toBe(false);
  });

  it('state survives a save round trip; unknown ids are dropped', () => {
    const s = createGatheringState();
    const tree = byKind('tree')[3]!;
    const rock = byKind('rock')[2]!;
    for (let i = 0; i < tree.maxHp; i++) hitNode(s, tree, ALL_TOOLS, 42);
    hitNode(s, rock, ALL_TOOLS, 43);
    const ids = new Map(nodes.map((n) => [n.id, n]));
    const saved: unknown = JSON.parse(
      JSON.stringify([...serializeGathering(s), ['t999_999', 0, 1]]),
    );
    const back = deserializeGathering(saved, ids);
    expect(back.nodes).toEqual(s.nodes);
    expect(deserializeGathering([[tree.id, 0, 'x']], ids).nodes.get(tree.id)).toEqual({
      hp: 0,
      depletedAt: 0,
    });
  });
});

describe('GatheringController', () => {
  function setup(node: GatherNode, tools: ToolId[]) {
    const inv = createInventory(8);
    for (const t of tools) addItem(inv, t, 1);
    const actor: GatheringActor & { faced: number } = {
      // Stand right next to the node, facing it.
      x: node.x - (node.radius + 0.5),
      z: node.z,
      yaw: Math.PI / 2,
      faced: 0,
      faceToward() {
        this.faced++;
      },
    };
    const disabled: object[] = [];
    const stumps: number[] = [];
    const events: string[] = [];
    const ctl = new GatheringController(
      nodes,
      createGatheringState(),
      inv,
      actor,
      {
        setEnabled: (tag, on) => {
          if (!on) disabled.push(tag);
          return true;
        },
        addCircle: (_x, _z, r) => void stumps.push(r),
      },
      {
        onAction: (_n, a) => events.push(a),
        onImpact: (_n, hp, dep) => events.push(`hit:${hp}${dep ? ':done' : ''}`),
        onDenied: (_n, r) => events.push(`deny:${r}`),
      },
    );
    return { ctl, inv, disabled, stumps, events };
  }

  const run = (ctl: GatheringController, seconds: number, held: boolean, now = 0) => {
    for (let t = 0; t < seconds; t += 1 / 60) ctl.step(1 / 60, now + t, { held, steering: false });
  };

  it('chops a tree down while the button is held, leaving a stump', () => {
    // A tree with no other node close by, so targeting is unambiguous.
    const tree = byKind('tree').find((t) =>
      nodes.every((n) => n === t || Math.hypot(n.x - t.x, n.z - t.z) > 4),
    )!;
    const { ctl, inv, disabled, stumps, events } = setup(tree, ['axe']);
    run(ctl, 0.2, false);
    expect(ctl.target).toBe(tree);
    run(ctl, ACTION_TIMING.chop.duration * (tree.maxHp + 1), true);
    expect(events.filter((e) => e === 'chop')).toHaveLength(tree.maxHp);
    expect(events).toContain('hit:0:done');
    expect(countItem(inv, 'wood')).toBeGreaterThanOrEqual(3);
    expect(disabled).toContain(tree.source);
    expect(stumps).toHaveLength(1);
    expect(ctl.target).toBeNull();
  });

  it('refuses without the tool and cancels a wind-up when the player walks away', () => {
    const rock = byKind('rock').find((r) =>
      nodes.every((n) => n === r || Math.hypot(n.x - r.x, n.z - r.z) > 4),
    )!;
    const a = setup(rock, []);
    run(a.ctl, 0.2, false);
    a.ctl.press();
    run(a.ctl, 0.1, false);
    expect(a.events).toEqual(['deny:wrong-tool']);

    const b = setup(rock, ['pickaxe']);
    run(b.ctl, 0.2, false);
    b.ctl.press();
    run(b.ctl, 0.1, false);
    expect(b.ctl.busy).toBe(true);
    b.ctl.step(1 / 60, 1, { held: false, steering: true });
    expect(b.ctl.busy).toBe(false);
    expect(countItem(b.inv, 'stone')).toBe(0);
  });
});
