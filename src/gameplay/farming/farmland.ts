import { FARM, SCARECROW } from '../../world/layout/valley';

/**
 * The farmland grid: 1 m tiles inside the fenced field (clear of the fence and the scarecrow).
 * Tiles are addressed by a stable index (col + row * cols), which is what saves store.
 */

export const TILE = 1;
const MARGIN = 0.75;

export interface Farmland {
  readonly cols: number;
  readonly rows: number;
  /** World x/z of the grid's corner (tile 0's min corner). */
  readonly x0: number;
  readonly z0: number;
  /** Tiles that can be farmed. */
  readonly usable: ReadonlySet<number>;
}

export function createFarmland(): Farmland {
  const cols = Math.floor(FARM.width - MARGIN * 2);
  const rows = Math.floor(FARM.depth - MARGIN * 2);
  const x0 = FARM.x - (cols * TILE) / 2;
  const z0 = FARM.z - (rows * TILE) / 2;
  const usable = new Set<number>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = x0 + (c + 0.5) * TILE;
      const cz = z0 + (r + 0.5) * TILE;
      if (Math.hypot(cx - SCARECROW.x, cz - SCARECROW.z) < 1.1) continue;
      usable.add(c + r * cols);
    }
  }
  return { cols, rows, x0, z0, usable };
}

/** The usable tile containing (x, z), or -1. */
export function tileAt(f: Farmland, x: number, z: number): number {
  const c = Math.floor((x - f.x0) / TILE);
  const r = Math.floor((z - f.z0) / TILE);
  if (c < 0 || r < 0 || c >= f.cols || r >= f.rows) return -1;
  const i = c + r * f.cols;
  return f.usable.has(i) ? i : -1;
}

export function tileCenter(f: Farmland, i: number): { x: number; z: number } {
  const c = i % f.cols;
  const r = Math.floor(i / f.cols);
  return { x: f.x0 + (c + 0.5) * TILE, z: f.z0 + (r + 0.5) * TILE };
}

/** True if (x, z) is on or within `margin` of the farmland. */
export function nearFarmland(f: Farmland, x: number, z: number, margin = 0): boolean {
  return (
    x >= f.x0 - margin &&
    x <= f.x0 + f.cols * TILE + margin &&
    z >= f.z0 - margin &&
    z <= f.z0 + f.rows * TILE + margin
  );
}
