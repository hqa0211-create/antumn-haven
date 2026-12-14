// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { detectCapabilities, detectIPad, probeWebGL2 } from '@/platform/capabilities';

const IPAD_DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const IPAD_LEGACY_UA =
  'Mozilla/5.0 (iPad; CPU OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

describe('detectIPad', () => {
  it('detects iPadOS Safari reporting a desktop Mac UA via multi-touch', () => {
    expect(detectIPad(IPAD_DESKTOP_UA, 5)).toBe(true);
  });

  it('does not treat a real Mac (no touch) as an iPad', () => {
    expect(detectIPad(IPAD_DESKTOP_UA, 0)).toBe(false);
  });

  it('detects legacy iPad UAs and rejects iPhones', () => {
    expect(detectIPad(IPAD_LEGACY_UA, 5)).toBe(true);
    expect(detectIPad(IPHONE_UA, 5)).toBe(false);
  });
});

describe('probeWebGL2', () => {
  it('reports unsupported when no WebGL2 context can be created', () => {
    const doc = {
      createElement: () => ({ getContext: () => null }),
    } as unknown as Document;
    expect(probeWebGL2(doc)).toEqual({ supported: false, maxTextureSize: null, renderer: null });
  });

  it('reads limits and releases the probe context', () => {
    let lost = false;
    const gl = {
      MAX_TEXTURE_SIZE: 1,
      RENDERER: 2,
      getParameter: (p: number) => (p === 1 ? 16384 : 'Apple GPU'),
      getExtension: () => ({ loseContext: () => (lost = true) }),
    };
    const doc = { createElement: () => ({ getContext: () => gl }) } as unknown as Document;

    expect(probeWebGL2(doc)).toEqual({
      supported: true,
      maxTextureSize: 16384,
      renderer: 'Apple GPU',
    });
    expect(lost).toBe(true);
  });
});

describe('detectCapabilities', () => {
  it('returns a complete snapshot without throwing', () => {
    // jsdom has no WebGL; stub it so the probe runs quietly.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const caps = detectCapabilities(window);
    expect(caps.devicePixelRatio).toBeGreaterThan(0);
    expect(typeof caps.isIPad).toBe('boolean');
    expect(caps.userAgent).toBe(navigator.userAgent);
  });
});
