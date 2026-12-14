import { describe, expect, it } from 'vitest';
import { pickTarget } from '@/interaction/targeting';

const c = (x: number, z: number, radius = 0.4, reach = 1) => ({ x, z, radius, reach });

describe('pickTarget', () => {
  it('ignores things out of reach', () => {
    expect(pickTarget(0, 0, 0, [c(0, 3)])).toBeNull();
  });

  it('prefers what the player faces over something slightly closer behind', () => {
    const ahead = c(0, 1.2);
    const behind = c(0, -1.0);
    expect(pickTarget(0, 0, 0, [behind, ahead])).toBe(ahead);
    expect(pickTarget(0, 0, Math.PI, [behind, ahead])).toBe(behind);
  });

  it('picks the nearest among things in front', () => {
    const near = c(0.2, 0.9);
    const far = c(-0.2, 1.3);
    expect(pickTarget(0, 0, 0, [far, near])).toBe(near);
  });
});
