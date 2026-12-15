/**
 * Chooses what the player is about to interact with: the closest thing within reach,
 * preferring what they are facing. Pure; works with any object that has a position and size.
 */

export interface TargetCandidate {
  readonly x: number;
  readonly z: number;
  /** Footprint radius. */
  readonly radius: number;
  /** Extra reach beyond the radius. */
  readonly reach: number;
}

/**
 * @param yaw player facing (radians; 0 = +z, matching the player model)
 * @returns the best candidate, or null if nothing is in reach
 */
export function pickTarget<T extends TargetCandidate>(
  px: number,
  pz: number,
  yaw: number,
  candidates: Iterable<T>,
  extraReach = 0,
): T | null {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  let best: T | null = null;
  let bestScore = Infinity;
  for (const c of candidates) {
    const dx = c.x - px;
    const dz = c.z - pz;
    const dist = Math.hypot(dx, dz);
    const gap = dist - c.radius;
    if (gap > c.reach + extraReach) continue;
    const facing = dist > 1e-4 ? (dx * fx + dz * fz) / dist : 1;
    // Things behind the player only count when very close.
    if (facing < -0.2 && gap > 0.35) continue;
    const score = gap - facing * 0.6;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}
