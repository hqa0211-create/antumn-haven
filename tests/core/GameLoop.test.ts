import { describe, expect, it } from 'vitest';
import { GameLoop } from '@/core/GameLoop';

const noSchedule = { request: () => 0, cancel: () => undefined };

describe('GameLoop', () => {
  it('runs whole fixed steps and interpolates the remainder', () => {
    const steps: number[] = [];
    const alphas: number[] = [];
    const loop = new GameLoop(
      (dt) => steps.push(dt),
      (a) => alphas.push(a),
      1 / 60,
      5,
      noSchedule,
    );
    loop.start();
    loop.tick(1000); // first tick primes one step
    loop.tick(1000 + 25); // 25 ms → one 16.7 ms step + remainder
    expect(steps).toHaveLength(2);
    expect(steps[0]).toBeCloseTo(1 / 60);
    expect(alphas[1]).toBeGreaterThan(0.45);
    expect(alphas[1]).toBeLessThan(0.55);
  });

  it('caps catch-up steps after a long hitch', () => {
    let n = 0;
    const loop = new GameLoop(
      () => n++,
      () => undefined,
      1 / 60,
      5,
      noSchedule,
    );
    loop.start();
    loop.tick(0);
    n = 0;
    loop.tick(5000);
    expect(n).toBe(5);
  });
});
