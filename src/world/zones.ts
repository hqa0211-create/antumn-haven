import { COTTAGE, HIDDEN_GLADE, VILLAGE } from './layout/valley';
import { lakeEllipse } from './terrain/heightfield';
import { forestDensity, inFarm } from './terrain/surface';

export type ZoneId = 'farm' | 'forest' | 'lake' | 'village' | 'glade' | 'meadow';

export const ZONE_NAMES: Readonly<Record<ZoneId, string>> = {
  farm: 'Haven Farm',
  forest: 'Autumn Forest',
  lake: 'Mirror Lake',
  village: 'Maplewood Village',
  glade: 'Hidden Glade',
  meadow: 'Golden Meadow',
};

/** Which named area a position belongs to (shown on the HUD while exploring). */
export function zoneAt(x: number, z: number): ZoneId {
  if (Math.hypot(x - HIDDEN_GLADE.x, z - HIDDEN_GLADE.z) < HIDDEN_GLADE.radius + 2) return 'glade';
  if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.radius + 5) return 'village';
  if (lakeEllipse(x, z) < 1.3) return 'lake';
  if (inFarm(x, z, 4) || Math.hypot(x - COTTAGE.x, z - COTTAGE.z) < 11) return 'farm';
  if (forestDensity(x, z) > 0.55) return 'forest';
  return 'meadow';
}
