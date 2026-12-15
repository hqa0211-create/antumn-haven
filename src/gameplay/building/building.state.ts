import type { BuildableId, SnapMode } from '../../data/buildings';
import type { InventoryState } from '../inventory/inventory.state';

/** A structure the player has built. `rot` follows Three.js `rotation.y` (front = local +z). */
export interface PlacedStructure {
  readonly id: number;
  readonly type: BuildableId;
  x: number;
  z: number;
  rot: number;
}

export interface BuildingState {
  readonly structures: Map<number, PlacedStructure>;
  /** Contents of each storage chest, by structure id. */
  readonly chests: Map<number, InventoryState>;
  nextId: number;
  /** The player's last placement grid choice. */
  snap: SnapMode;
}

export function createBuildingState(): BuildingState {
  return { structures: new Map(), chests: new Map(), nextId: 1, snap: '1' };
}
