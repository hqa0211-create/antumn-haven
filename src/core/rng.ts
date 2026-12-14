/**
 * Small, fast, seedable PRNG (mulberry32). Deterministic across platforms, so the same seed
 * produces the same world layout / decoration every run — important for saves that only store
 * deltas from generated content.
 */
export type Rng = () => number;

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Uniform float in [min, max). */
export function randRange(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}

/** Uniform pick from a non-empty array. */
export function randPick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('randPick: empty array');
  return items[Math.floor(rng() * items.length)] as T;
}
