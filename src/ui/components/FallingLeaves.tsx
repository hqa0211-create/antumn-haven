import { useMemo } from 'preact/hooks';
import { createRng, randPick, randRange } from '../../core/rng';

const LEAF_COLORS = ['#e8742a', '#d94f1e', '#f2a93b', '#c8401f', '#f5c451', '#b8562a'] as const;

export interface LeafSpec {
  readonly left: number; // vw %
  readonly size: number; // px
  readonly delay: number; // s
  readonly duration: number; // s
  readonly drift: number; // vw
  readonly spin: number; // deg
  readonly color: string;
}

/** Deterministic leaf layout so the screen looks the same each launch (and is testable). */
export function generateLeaves(count: number, seed: number): LeafSpec[] {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => ({
    left: randRange(rng, 0, 100),
    size: randRange(rng, 14, 30),
    delay: -randRange(rng, 0, 14),
    duration: randRange(rng, 10, 18),
    drift: randRange(rng, -12, 12),
    spin: randRange(rng, 240, 720) * (rng() < 0.5 ? -1 : 1),
    color: randPick(rng, LEAF_COLORS),
  }));
}

/**
 * Lightweight CSS-only falling leaves: transform/opacity animations run on the compositor,
 * so they cost almost nothing on the GPU. Disabled with `prefers-reduced-motion`.
 */
export function FallingLeaves({ count, seed }: { readonly count: number; readonly seed: number }) {
  const leaves = useMemo(() => generateLeaves(count, seed), [count, seed]);
  return (
    <div class="leaves" aria-hidden="true">
      {leaves.map((l, i) => (
        <span
          key={i}
          class="leaf"
          style={{
            left: `${l.left}%`,
            width: `${l.size}px`,
            height: `${l.size}px`,
            background: l.color,
            animationDelay: `${l.delay}s`,
            animationDuration: `${l.duration}s`,
            '--drift': `${l.drift}vw`,
            '--spin': `${l.spin}deg`,
          }}
        />
      ))}
    </div>
  );
}
