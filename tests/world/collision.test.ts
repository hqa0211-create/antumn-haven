import { describe, expect, it } from 'vitest';
import { CollisionWorld, penetration } from '@/world/collision';
import { SPAWN } from '@/world/layout/valley';
import { Heightfield } from '@/world/terrain/heightfield';

describe('collision', () => {
  it('pushes a circle out of another circle', () => {
    const push = { x: 0, z: 0 };
    const hit = penetration({ kind: 'circle', x: 0, z: 0, r: 1 }, 1.2, 0, 0.35, push);
    expect(hit).toBe(true);
    expect(push.x).toBeCloseTo(0.15);
    expect(penetration({ kind: 'circle', x: 0, z: 0, r: 1 }, 2, 0, 0.35, null)).toBe(false);
  });

  it('slides along a box instead of passing through it', () => {
    const world = new CollisionWorld(new Heightfield());
    const x = SPAWN.x;
    const z = SPAWN.z;
    world.addBox(x, z + 2, 3, 0.5, 0);
    const out = { x: 0, z: 0 };
    // Walk diagonally into the wall's south face.
    world.resolve(x, z + 1.1, x + 0.3, z + 1.4, 0.35, out);
    expect(out.z).toBeLessThanOrEqual(z + 2 - 0.5 - 0.35 + 1e-3);
    expect(out.x).toBeGreaterThan(x + 0.2);
  });
});

describe('switchable colliders', () => {
  it('a disabled collider no longer blocks', () => {
    const world = new CollisionWorld(new Heightfield());
    const tag = {};
    world.addCircle(SPAWN.x, SPAWN.z + 2, 0.5, tag);
    expect(world.overlaps(SPAWN.x, SPAWN.z + 2, 0.35)).toBe(true);
    expect(world.setEnabled(tag, false)).toBe(true);
    expect(world.overlaps(SPAWN.x, SPAWN.z + 2, 0.35)).toBe(false);
    expect(world.setEnabled({}, false)).toBe(false);
  });
});
