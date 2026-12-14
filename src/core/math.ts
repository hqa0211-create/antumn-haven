/** Small math helpers shared by gameplay and rendering. Allocation-free. */

export interface Vec2 {
  x: number;
  z: number;
}

export const clamp = (v: number, min: number, max: number): number =>
  v < min ? min : v > max ? max : v;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent exponential smoothing factor for `lambda` (1/s). */
export const dampFactor = (lambda: number, dt: number): number => 1 - Math.exp(-lambda * dt);

export const damp = (current: number, target: number, lambda: number, dt: number): number =>
  lerp(current, target, dampFactor(lambda, dt));

/** Wraps an angle to (-PI, PI]. */
export function wrapAngle(a: number): number {
  const TAU = Math.PI * 2;
  a = ((a % TAU) + TAU) % TAU;
  return a > Math.PI ? a - TAU : a;
}

/** Smoothly turns `current` toward `target` along the shortest arc. */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  return current + wrapAngle(target - current) * dampFactor(lambda, dt);
}

export interface SegmentHit {
  /** Distance from the point to the closest point on the polyline. */
  distance: number;
  /** Index of the closest segment. */
  segment: number;
  /** 0..1 position along that segment. */
  t: number;
}

const scratchHit: SegmentHit = { distance: 0, segment: 0, t: 0 };

/**
 * Closest point on a polyline. Returns a shared scratch object — copy fields if you need to keep
 * them (this function runs tens of thousands of times while the world is generated).
 */
export function closestOnPolyline(px: number, pz: number, points: readonly Vec2[]): SegmentHit {
  let best = Infinity;
  let bestSeg = 0;
  let bestT = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    const t = len2 > 0 ? clamp(((px - a.x) * abx + (pz - a.z) * abz) / len2, 0, 1) : 0;
    const dx = px - (a.x + abx * t);
    const dz = pz - (a.z + abz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < best) {
      best = d2;
      bestSeg = i;
      bestT = t;
    }
  }
  scratchHit.distance = Math.sqrt(best);
  scratchHit.segment = bestSeg;
  scratchHit.t = bestT;
  return scratchHit;
}

export const distanceToPolyline = (px: number, pz: number, points: readonly Vec2[]): number =>
  closestOnPolyline(px, pz, points).distance;

/** Total length of a polyline. */
export function polylineLength(points: readonly Vec2[]): number {
  let len = 0;
  for (let i = 0; i < points.length - 1; i++) {
    len += Math.hypot(points[i + 1]!.x - points[i]!.x, points[i + 1]!.z - points[i]!.z);
  }
  return len;
}

/** Point and unit tangent at arc-length `s` along a polyline. */
export function samplePolyline(
  points: readonly Vec2[],
  s: number,
): { x: number; z: number; tx: number; tz: number } {
  let remaining = s;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (remaining <= segLen || i === points.length - 2) {
      const t = segLen > 0 ? clamp(remaining / segLen, 0, 1) : 0;
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        tx: segLen > 0 ? (b.x - a.x) / segLen : 1,
        tz: segLen > 0 ? (b.z - a.z) / segLen : 0,
      };
    }
    remaining -= segLen;
  }
  const last = points[points.length - 1] ?? { x: 0, z: 0 };
  return { x: last.x, z: last.z, tx: 1, tz: 0 };
}
