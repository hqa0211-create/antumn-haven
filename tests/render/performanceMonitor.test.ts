import { describe, expect, it } from 'vitest';
import { PerformanceMonitor } from '@/render/performanceMonitor';

const run = (m: PerformanceMonitor, ms: number, seconds: number, atMin = true, lower = true) => {
  let fired = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (m.update(ms, atMin, lower)) fired++;
  return fired;
};

describe('PerformanceMonitor', () => {
  it('asks for a lighter preset after sustained slowness at minimum resolution', () => {
    const m = new PerformanceMonitor({ sustainS: 4, settleS: 2 });
    expect(run(m, 50, 2)).toBe(0); // settling
    expect(run(m, 50, 7)).toBe(1);
  });

  it('does nothing while resolution can still drop, or at the lightest preset', () => {
    const m = new PerformanceMonitor({ settleS: 0 });
    expect(run(m, 50, 10, false, true)).toBe(0);
    expect(run(m, 50, 10, true, false)).toBe(0);
  });

  it('stays quiet at a healthy frame rate and reports the slowest frame', () => {
    const m = new PerformanceMonitor({ settleS: 0 });
    expect(run(m, 16.7, 10)).toBe(0);
    m.update(120, true, true);
    for (let i = 0; i < 60; i++) m.update(16.7, true, true);
    expect(m.worstFrameMs).toBeGreaterThanOrEqual(100);
    expect(m.averageFps).toBeGreaterThan(50);
  });
});
