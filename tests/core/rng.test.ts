import { describe, expect, it } from 'vitest';
import { createRng, randPick, randRange } from '@/core/rng';

describe('createRng', () => {
  it('is deterministic for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 5 }, () => a());
    const seqB = Array.from({ length: 5 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('differs between seeds', () => {
    expect(createRng(1)()).not.toEqual(createRng(2)());
  });

  it('produces values in [0, 1)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('helpers', () => {
  it('randRange stays within bounds', () => {
    const rng = createRng(3);
    for (let i = 0; i < 200; i++) {
      const v = randRange(rng, -5, 5);
      expect(v).toBeGreaterThanOrEqual(-5);
      expect(v).toBeLessThan(5);
    }
  });

  it('randPick returns an element and rejects empty arrays', () => {
    const rng = createRng(9);
    const items = ['oak', 'maple', 'birch'] as const;
    expect(items).toContain(randPick(rng, items));
    expect(() => randPick(rng, [])).toThrow();
  });
});
