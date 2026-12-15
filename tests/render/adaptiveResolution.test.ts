import { describe, expect, it } from 'vitest';
import { AdaptiveResolution } from '@/render/adaptiveResolution';

function run(ar: AdaptiveResolution, frameMs: number, seconds: number): void {
  for (let t = 0; t < seconds * 1000; t += frameMs) ar.update(frameMs);
}

describe('AdaptiveResolution', () => {
  it('lowers resolution when frames are slow, never below the minimum', () => {
    const ar = new AdaptiveResolution(1, 2, 1.6);
    run(ar, 40, 3);
    expect(ar.value).toBeLessThan(1.6);
    run(ar, 40, 60);
    expect(ar.value).toBe(1);
  });

  it('raises resolution slowly when there is headroom, up to the maximum', () => {
    const ar = new AdaptiveResolution(1, 1.4, 1);
    run(ar, 10, 5);
    expect(ar.value).toBe(1);
    run(ar, 10, 60);
    expect(ar.value).toBe(1.4);
  });

  it('ignores hitches longer than 250 ms', () => {
    const ar = new AdaptiveResolution(1, 2, 1.5);
    expect(ar.update(1000)).toBe(false);
    expect(ar.averageFrameMs).toBeCloseTo(16.7);
  });

  it('configure clamps to the new range', () => {
    const ar = new AdaptiveResolution(1, 2, 1.8);
    ar.configure(0.75, 1.1, 1.8);
    expect(ar.value).toBe(1.1);
  });
});
