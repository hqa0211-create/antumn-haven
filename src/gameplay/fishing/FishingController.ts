import { FIGHT, FISH, type FishId, MAX_STRAIN } from '../../data/fish';
import type { GatheringActor } from '../gathering/GatheringController';
import type { InventoryState } from '../inventory/inventory.state';
import { addItem, hasItem } from '../inventory/inventory.system';
import type { FishingState } from './fishing.state';
import {
  advanceMeter,
  createMeter,
  hasEscaped,
  isLanded,
  type JournalUpdate,
  type Meter,
  pickFish,
  pull,
  type PullResult,
  type Random,
  recordCatch,
  rollSize,
} from './fishing.system';
import {
  CAST_MAX,
  type CastSearch,
  type CastTarget,
  castToward,
  findCast,
  type Height,
} from './waters';

/**
 * Runs fishing for the player, one phase at a time:
 *
 *   idle ─press─▶ casting ─▶ waiting ─(bite)─▶ bite ─press─▶ reeling ─(landed)─▶ landing ─▶ idle
 *                                │   ◀─(missed the bite)──┘        └─(escaped)─▶ idle
 *                                └─press or walk away─▶ reelIn ─▶ idle
 *
 * One button does everything: cast, hook on the bite, and pull during the fight.
 */

export const CAST_DURATION = 0.75;
/** Moment in the cast when the line leaves the rod. */
export const CAST_RELEASE = 0.42;
export const LANDING_DURATION = 1.15;
export const REEL_IN_DURATION = 0.45;
/** First bite comes after this many seconds (random in range). */
export const BITE_DELAY: readonly [number, number] = [2.5, 8];

export interface CatchResult {
  readonly fish: FishId;
  readonly size: number;
  /** False if the bag was full and the fish was let go. */
  readonly kept: boolean;
  readonly journal: JournalUpdate;
}

export type FishingPhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'casting'; t: number; readonly target: CastTarget }
  | {
      readonly kind: 'waiting';
      t: number;
      readonly target: CastTarget;
      biteAt: number;
      nibbles: number[];
      lastNibble: number;
    }
  | {
      readonly kind: 'bite';
      t: number;
      readonly target: CastTarget;
      readonly fish: FishId;
      readonly window: number;
    }
  | { readonly kind: 'reeling'; readonly target: CastTarget; readonly meter: Meter }
  | {
      readonly kind: 'landing';
      t: number;
      readonly target: CastTarget;
      readonly result: CatchResult;
    }
  | { readonly kind: 'reelIn'; t: number; readonly target: CastTarget };

export type EscapeReason = 'strain' | 'slack';

export interface FishingEvents {
  readonly onCast?: (target: CastTarget) => void;
  readonly onLand?: (target: CastTarget) => void;
  readonly onNibble?: (target: CastTarget) => void;
  readonly onBite?: (target: CastTarget, fish: FishId) => void;
  readonly onMissedBite?: (target: CastTarget) => void;
  readonly onHook?: (target: CastTarget, meter: Meter) => void;
  readonly onPull?: (result: PullResult, meter: Meter) => void;
  readonly onEscape?: (target: CastTarget, reason: EscapeReason, fish: FishId) => void;
  readonly onCatch?: (target: CastTarget, result: CatchResult) => void;
  readonly onReelIn?: (target: CastTarget, early: boolean) => void;
  readonly onDenied?: (message: string) => void;
}

export interface FishingInput {
  /** The player is pushing the joystick (walking away reels in). */
  readonly steering: boolean;
  /** The player is walking to a tapped spot. */
  readonly walking: boolean;
}

const DENY: Record<'no-rod' | 'no-water' | 'not-a-spot', string> = {
  'no-rod': 'You need a fishing rod',
  'no-water': 'Face the lake or a river fishing spot to cast',
  'not-a-spot': 'No fish here. Try a river fishing spot: look for the ripples',
};

export class FishingController {
  phase: FishingPhase = { kind: 'idle' };
  /** Where a cast from here would land (checked while idle). */
  search: CastSearch = { ok: false, reason: 'no-water' };
  /** A point on the water the player tapped: walk to the shore, then cast there. */
  autoCast: { x: number; z: number } | null = null;
  revision = 0;

  private queued = false;
  private retarget = 0;
  private denyCooldown = 0;

  constructor(
    readonly state: FishingState,
    readonly inventory: InventoryState,
    private readonly actor: GatheringActor,
    private readonly height: Height,
    private readonly events: FishingEvents = {},
    private readonly random: Random = Math.random,
  ) {}

  /** Something is going on (a line is out, a fish is on…). */
  get active(): boolean {
    return this.phase.kind !== 'idle';
  }

  get hasRod(): boolean {
    return hasItem(this.inventory, 'fishingRod');
  }

  /** Facing fishable water with a rod: the action button casts. */
  get ready(): boolean {
    return this.search.ok && this.hasRod;
  }

  /** The single fishing button: cast / hook / pull. */
  press(): void {
    this.queued = true;
  }

  setAutoCast(point: { x: number; z: number } | null): void {
    this.autoCast = point;
  }

  step(dt: number, input: FishingInput): void {
    this.denyCooldown = Math.max(0, this.denyCooldown - dt);
    const pressed = this.queued;
    this.queued = false;
    const p = this.phase;

    switch (p.kind) {
      case 'idle': {
        this.retarget -= dt;
        if (this.retarget <= 0) {
          this.retarget = 0.1;
          this.search = findCast(this.actor.x, this.actor.z, this.actor.yaw, this.height);
        }
        if (this.autoCast && !input.walking) {
          const a = this.autoCast;
          this.autoCast = null;
          const d = Math.hypot(a.x - this.actor.x, a.z - this.actor.z);
          if (d > CAST_MAX + 1.5) return;
          this.tryCast(castToward(this.actor.x, this.actor.z, a.x, a.z, this.height));
          return;
        }
        if (pressed) this.tryCast(this.search);
        return;
      }
      case 'casting':
        p.t += dt;
        this.actor.faceToward(p.target.x, p.target.z);
        if (p.t >= CAST_DURATION) {
          this.phase = this.waiting(p.target);
          this.events.onLand?.(p.target);
        }
        return;
      case 'waiting':
        p.t += dt;
        if (pressed || input.steering)
          return this.reelIn(p.target, pressed && p.t - p.lastNibble < 0.6);
        if (p.nibbles.length && p.t >= p.nibbles[0]!) {
          p.nibbles.shift();
          p.lastNibble = p.t;
          this.events.onNibble?.(p.target);
        }
        if (p.t >= p.biteAt) {
          const fish = pickFish(p.target.water, this.random);
          this.phase = {
            kind: 'bite',
            t: 0,
            target: p.target,
            fish,
            window: FIGHT[FISH[fish].rarity].biteWindow,
          };
          this.events.onBite?.(p.target, fish);
        }
        return;
      case 'bite':
        p.t += dt;
        if (pressed) {
          const meter = createMeter(p.fish, this.random);
          this.phase = { kind: 'reeling', target: p.target, meter };
          this.events.onHook?.(p.target, meter);
          return;
        }
        if (input.steering) return this.reelIn(p.target, false);
        if (p.t > p.window) {
          // Too slow: the fish lets go. Keep the line out for another try.
          this.events.onMissedBite?.(p.target);
          this.phase = this.waiting(p.target);
        }
        return;
      case 'reeling': {
        const m = p.meter;
        advanceMeter(m, dt);
        this.actor.faceToward(p.target.x, p.target.z);
        if (pressed) {
          const r = pull(m, this.random);
          this.events.onPull?.(r, m);
          if (isLanded(m)) return this.land(p.target, m.fish);
        }
        if (hasEscaped(m)) {
          this.phase = { kind: 'idle' };
          this.retarget = 0;
          this.events.onEscape?.(p.target, m.strain >= MAX_STRAIN ? 'strain' : 'slack', m.fish);
        }
        return;
      }
      case 'landing':
      case 'reelIn': {
        p.t += dt;
        const end = p.kind === 'landing' ? LANDING_DURATION : REEL_IN_DURATION;
        if (p.t >= end) {
          this.phase = { kind: 'idle' };
          this.retarget = 0;
        }
        return;
      }
    }
  }

  private tryCast(search: CastSearch): void {
    if (!this.hasRod) return this.deny(DENY['no-rod']);
    if (!search.ok) return this.deny(DENY[search.reason]);
    const target = search.target;
    this.actor.faceToward(target.x, target.z);
    this.phase = { kind: 'casting', t: 0, target };
    this.events.onCast?.(target);
  }

  private waiting(target: CastTarget): FishingPhase {
    const [a, b] = BITE_DELAY;
    const biteAt = a + this.random() * (b - a);
    // A few teasing nibbles before the real bite.
    const nibbles: number[] = [];
    const n = Math.floor(this.random() * 3);
    for (let i = 0; i < n; i++) nibbles.push(0.8 + this.random() * Math.max(0, biteAt - 1.6));
    nibbles.sort((x, y) => x - y);
    return { kind: 'waiting', t: 0, target, biteAt, nibbles, lastNibble: -10 };
  }

  private reelIn(target: CastTarget, early: boolean): void {
    this.phase = { kind: 'reelIn', t: 0, target };
    this.events.onReelIn?.(target, early);
  }

  private land(target: CastTarget, fish: FishId): void {
    const size = rollSize(fish, this.random);
    const kept = addItem(this.inventory, fish, 1) > 0;
    const journal = recordCatch(this.state, fish, size);
    const result: CatchResult = { fish, size, kept, journal };
    this.revision++;
    this.phase = { kind: 'landing', t: 0, target, result };
    this.events.onCatch?.(target, result);
  }

  private deny(message: string): void {
    if (this.denyCooldown > 0) return;
    this.denyCooldown = 1.2;
    this.events.onDenied?.(message);
  }
}
