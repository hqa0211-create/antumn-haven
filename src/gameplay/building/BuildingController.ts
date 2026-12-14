import {
  type BuildableId,
  BUILDABLES,
  type Cost,
  ROTATE_STEP,
  SNAP_MODES,
  type SnapMode,
} from '../../data/buildings';
import type { InventoryState } from '../inventory/inventory.state';
import { hasItem } from '../inventory/inventory.system';
import type { BuildingState, PlacedStructure } from './building.state';
import {
  checkPlacement,
  normalizeAngle,
  payCost,
  type PlacementCheck,
  type PlacementWorld,
  placeStructure,
  refundCost,
  removeStructure,
  snapAngle,
  snapPosition,
} from './building.system';

/**
 * Build mode as a state machine, independent of rendering and input:
 *
 *  off ──open──▶ browse ──choose──▶ placing ──confirm──▶ (built) ──▶ placing again / browse
 *                  ▲  ▲                │cancel
 *                  │  └────────────────┘
 *                  └─deselect── selected ──move──▶ placing (moving) ──confirm/cancel──▶ selected
 *                                   │rotate (in place) / remove (refund)
 *
 * While placing, a cursor follows the player's input; the structure snaps to the grid from the
 * cursor (or follows it exactly when placing freely) and is checked against the plots, the
 * ground, everything in the way and the player's resources on every change.
 */

export type BuildMode =
  | { readonly kind: 'off' }
  | { readonly kind: 'browse' }
  | {
      readonly kind: 'placing';
      readonly type: BuildableId;
      /** The cursor (unsnapped). */
      cx: number;
      cz: number;
      rot: number;
      /** Where the structure would stand (snapped). */
      x: number;
      z: number;
      check: PlacementCheck;
      /** Set when moving an existing structure (no cost). */
      readonly moving: PlacedStructure | null;
    }
  | { readonly kind: 'selected'; readonly id: number };

export type PlacingMode = Extract<BuildMode, { kind: 'placing' }>;

/** Keeps structures solid in the collision world. */
export interface StructureColliders {
  add(s: PlacedStructure): void;
  remove(s: PlacedStructure): void;
  setEnabled(s: PlacedStructure, on: boolean): void;
}

export interface BuildingEvents {
  onPlaced?(s: PlacedStructure, moved: boolean): void;
  onRemoved?(s: PlacedStructure, lost: readonly Cost[]): void;
  onRotated?(s: PlacedStructure): void;
  onDenied?(message: string): void;
  onModeChange?(mode: BuildMode): void;
}

export class BuildingController {
  mode: BuildMode = { kind: 'off' };
  /** Bumped whenever the farm's structures (or a chest) change, for autosave. */
  revision = 0;
  /** Bumped on every change the HUD shows (mode, cursor, check). */
  uiRevision = 0;
  /** Rotation carried between placements. */
  private lastRot = 0;

  constructor(
    readonly state: BuildingState,
    readonly inventory: InventoryState,
    private readonly world: PlacementWorld,
    private readonly colliders: StructureColliders,
    private readonly events: BuildingEvents = {},
  ) {
    for (const s of state.structures.values()) colliders.add(s);
  }

  get active(): boolean {
    return this.mode.kind !== 'off';
  }

  get placing(): PlacingMode | null {
    return this.mode.kind === 'placing' ? this.mode : null;
  }

  get selected(): PlacedStructure | null {
    return this.mode.kind === 'selected' ? (this.state.structures.get(this.mode.id) ?? null) : null;
  }

  get snap(): SnapMode {
    return this.state.snap;
  }

  hasHammer(): boolean {
    return hasItem(this.inventory, 'hammer');
  }

  /** Enters build mode (needs the hammer). */
  open(): boolean {
    if (this.active) return true;
    if (!this.hasHammer()) {
      this.events.onDenied?.('You need a hammer to build');
      return false;
    }
    this.setMode({ kind: 'browse' });
    return true;
  }

  /** Leaves build mode (a structure being moved goes back where it was). */
  close(): void {
    this.abandonMove();
    this.setMode({ kind: 'off' });
  }

  /** Starts placing a new `type` with the cursor at (x, z). */
  choose(type: BuildableId, x: number, z: number): void {
    if (!this.active) return;
    this.abandonMove();
    const rot = this.state.snap === 'free' ? this.lastRot : snapAngle(this.lastRot, Math.PI / 4);
    this.setMode(this.placingMode(type, x, z, rot, null));
  }

  /** Moves the cursor to (x, z). */
  setCursor(x: number, z: number): void {
    const p = this.placing;
    if (!p) return;
    p.cx = x;
    p.cz = z;
    this.recheck();
  }

  /** Moves the cursor by (dx, dz). */
  moveCursor(dx: number, dz: number): void {
    const p = this.placing;
    if (p) this.setCursor(p.cx + dx, p.cz + dz);
  }

  /** Turns the piece being placed (or the selected structure, in place). `dir` = ±1. */
  rotate(dir: number): void {
    const step = ROTATE_STEP[this.state.snap];
    const p = this.placing;
    if (p) {
      p.rot = normalizeAngle(p.rot + dir * step);
      if (!p.moving) this.lastRot = p.rot;
      this.recheck();
      return;
    }
    const s = this.selected;
    if (!s) return;
    // In place: allowed only if it still fits.
    const rot = normalizeAngle(s.rot + dir * step);
    const pos = snapPosition(s.type, s.x, s.z, rot, this.state.snap);
    this.colliders.setEnabled(s, false);
    const check = checkPlacement(this.state, s.type, pos.x, pos.z, rot, this.world, null, s.id);
    if (!check.ok) {
      this.colliders.setEnabled(s, true);
      this.events.onDenied?.(
        check.problem === 'blocked' ? 'No room to turn it here' : check.message,
      );
      return;
    }
    this.colliders.remove(s);
    s.x = pos.x;
    s.z = pos.z;
    s.rot = rot;
    this.colliders.add(s);
    this.revision++;
    this.uiRevision++;
    this.events.onRotated?.(s);
  }

  setSnap(mode: SnapMode): void {
    this.state.snap = mode;
    const p = this.placing;
    if (p && mode !== 'free') p.rot = snapAngle(p.rot, Math.PI / 4);
    this.revision++;
    this.recheck();
  }

  cycleSnap(): SnapMode {
    const i = SNAP_MODES.indexOf(this.state.snap);
    this.setSnap(SNAP_MODES[(i + 1) % SNAP_MODES.length]!);
    return this.state.snap;
  }

  /** Re-runs the placement check (e.g. after the bag changed). */
  recheck(): void {
    const p = this.placing;
    if (!p) return;
    const pos = snapPosition(p.type, p.cx, p.cz, p.rot, this.state.snap);
    p.x = pos.x;
    p.z = pos.z;
    p.check = checkPlacement(
      this.state,
      p.type,
      p.x,
      p.z,
      p.rot,
      this.world,
      p.moving ? null : this.inventory,
      p.moving?.id ?? null,
    );
    this.uiRevision++;
  }

  /** Builds the piece (or puts the moved structure down) if the spot is good. */
  confirm(): PlacedStructure | null {
    const p = this.placing;
    if (!p) return null;
    this.recheck();
    if (!p.check.ok) {
      this.events.onDenied?.(p.check.message);
      return null;
    }
    if (p.moving) {
      const s = p.moving;
      this.colliders.remove(s);
      s.x = p.x;
      s.z = p.z;
      s.rot = p.rot;
      this.colliders.add(s);
      this.revision++;
      this.setMode({ kind: 'selected', id: s.id });
      this.events.onPlaced?.(s, true);
      return s;
    }
    const def = BUILDABLES[p.type];
    if (!payCost(this.inventory, def)) {
      this.events.onDenied?.(p.check.message);
      return null;
    }
    const s = placeStructure(this.state, p.type, p.x, p.z, p.rot);
    this.colliders.add(s);
    this.revision++;
    this.events.onPlaced?.(s, false);
    if (def.category === 'buildings') this.setMode({ kind: 'browse' });
    else {
      // Keep placing the same piece; fences carry on from the end of the last one.
      if (def.category === 'fences') {
        const step = def.w;
        p.cx = p.x + Math.cos(p.rot) * step;
        p.cz = p.z - Math.sin(p.rot) * step;
      }
      this.recheck();
    }
    return s;
  }

  /** Steps back: placing → browse (or back to the selection when moving), selected → browse. */
  cancel(): void {
    const m = this.mode;
    if (m.kind === 'placing') {
      if (m.moving) {
        this.colliders.setEnabled(m.moving, true);
        this.setMode({ kind: 'selected', id: m.moving.id });
      } else this.setMode({ kind: 'browse' });
    } else if (m.kind === 'selected') this.setMode({ kind: 'browse' });
    else if (m.kind === 'browse') this.close();
  }

  /** Selects a placed structure (null deselects). */
  select(id: number | null): void {
    if (!this.active) return;
    this.abandonMove();
    if (id !== null && this.state.structures.has(id)) this.setMode({ kind: 'selected', id });
    else this.setMode({ kind: 'browse' });
  }

  /** Picks a placed structure up to move it (free of charge). */
  startMove(id: number): void {
    const s = this.state.structures.get(id);
    if (!s || !this.active) return;
    this.abandonMove();
    this.colliders.setEnabled(s, false);
    this.setMode(this.placingMode(s.type, s.x, s.z, s.rot, s));
  }

  /** Takes a structure down and refunds its cost. */
  remove(id: number): boolean {
    const s = this.state.structures.get(id);
    if (!s) return false;
    const removed = removeStructure(this.state, id);
    if (!removed) {
      this.events.onDenied?.('Empty the chest first');
      return false;
    }
    this.colliders.remove(s);
    const lost = refundCost(this.inventory, BUILDABLES[s.type]);
    this.revision++;
    if (this.mode.kind === 'selected' && this.mode.id === id) this.setMode({ kind: 'browse' });
    this.events.onRemoved?.(s, lost);
    return true;
  }

  private placingMode(
    type: BuildableId,
    x: number,
    z: number,
    rot: number,
    moving: PlacedStructure | null,
  ): PlacingMode {
    const mode: PlacingMode = {
      kind: 'placing',
      type,
      cx: x,
      cz: z,
      rot: normalizeAngle(rot),
      x,
      z,
      moving,
      check: { ok: false, problem: null, message: '', zone: null, y: 0, missing: [] },
    };
    return mode;
  }

  private abandonMove(): void {
    const p = this.placing;
    if (p?.moving) this.colliders.setEnabled(p.moving, true);
  }

  private setMode(mode: BuildMode): void {
    this.mode = mode;
    if (mode.kind === 'placing') this.recheck();
    this.uiRevision++;
    this.events.onModeChange?.(mode);
  }
}
