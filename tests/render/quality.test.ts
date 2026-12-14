import { describe, expect, it } from 'vitest';
import {
  QUALITY_LEVELS,
  QUALITY_PRESETS,
  pickDefaultQuality,
  resolveQuality,
} from '@/render/quality';

describe('quality presets', () => {
  it('scale monotonically from Performance to Beautiful', () => {
    const [p, b, f] = QUALITY_LEVELS.map((l) => QUALITY_PRESETS[l]);
    expect(p!.pixelRatio).toBeLessThan(b!.pixelRatio);
    expect(b!.pixelRatio).toBeLessThan(f!.pixelRatio);
    expect(p!.drawDistance).toBeLessThan(f!.drawDistance);
  });

  it('picks Beautiful on iPad and desktop, scales down on phones', () => {
    expect(pickDefaultQuality({ isIPad: true, isTouch: true, hardwareConcurrency: 8 })).toBe(
      'beautiful',
    );
    expect(pickDefaultQuality({ isIPad: false, isTouch: false, hardwareConcurrency: 4 })).toBe(
      'beautiful',
    );
    expect(pickDefaultQuality({ isIPad: false, isTouch: true, hardwareConcurrency: 6 })).toBe(
      'balanced',
    );
    expect(pickDefaultQuality({ isIPad: false, isTouch: true, hardwareConcurrency: null })).toBe(
      'performance',
    );
  });

  it('honours an explicit choice over Auto', () => {
    const d = { isIPad: true, isTouch: true, hardwareConcurrency: 8 };
    expect(resolveQuality('performance', d)).toBe(QUALITY_PRESETS.performance);
  });
});
