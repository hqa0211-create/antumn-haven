/**
 * The valley clock. Pure functions on `ClockState`, no rendering.
 *
 * A day runs on game minutes (0..1440, midnight = 0). Daytime hours pass at the normal pace and
 * night hours twice as fast, so evenings feel cosy without the dark lasting too long:
 * a whole day is about 16 real minutes (≈12 of daylight, ≈4 of night).
 *
 * A new day starts at dawn (6:00): daily objectives refresh and animals have new produce.
 */

export interface ClockState {
  /** Day number, starting at 1. */
  day: number;
  /** Minutes since midnight, 0 ≤ minutes < 1440. */
  minutes: number;
}

export const MINUTES_PER_DAY = 24 * 60;
/** When a new day starts. */
export const DAWN = 6 * 60;
/** Daylight hours run from dawn until this time; night hours pass faster. */
export const NIGHTFALL = 20 * 60;
/** Real seconds per game hour in the day; night hours take half as long. */
export const SECONDS_PER_DAY_HOUR = 50;
export const NIGHT_SPEEDUP = 2;
/** A new game starts on a fresh morning. */
export const START_MINUTES = 7 * 60;
/** From this time on, the player may sleep through to the next morning. */
export const BEDTIME = 18 * 60;

export function createClock(): ClockState {
  return { day: 1, minutes: START_MINUTES };
}

export const isNightTime = (minutes: number): boolean => minutes >= NIGHTFALL || minutes < DAWN;

/** Game minutes per real second at this time of day. */
export function minutesPerSecond(minutes: number): number {
  const base = 60 / SECONDS_PER_DAY_HOUR;
  return isNightTime(minutes) ? base * NIGHT_SPEEDUP : base;
}

/**
 * Advances the clock by `dt` real seconds. Returns how many new days began (dawn crossings),
 * normally 0 or 1.
 */
export function advanceClock(c: ClockState, dt: number): number {
  let left = Math.max(0, dt);
  let newDays = 0;
  // Step through at most a few segments so a long `dt` still crosses dawn and nightfall correctly.
  for (let guard = 0; left > 1e-9 && guard < 64; guard++) {
    const rate = minutesPerSecond(c.minutes);
    // The next boundary where the rate (or the day) changes.
    const next = nextBoundary(c.minutes);
    const span = next - c.minutes;
    const need = span / rate;
    if (left < need) {
      c.minutes += left * rate;
      left = 0;
    } else {
      c.minutes = next;
      left -= need;
      if (c.minutes >= MINUTES_PER_DAY) c.minutes -= MINUTES_PER_DAY;
      if (Math.abs(c.minutes - DAWN) < 1e-9) {
        c.day++;
        newDays++;
      }
    }
  }
  return newDays;
}

/** The next minute mark (> minutes) where something changes: dawn, nightfall or midnight. */
function nextBoundary(minutes: number): number {
  if (minutes < DAWN) return DAWN;
  if (minutes < NIGHTFALL) return NIGHTFALL;
  return MINUTES_PER_DAY;
}

/** Whether the player may go to bed now. */
export const canSleep = (minutes: number): boolean => minutes >= BEDTIME || minutes < DAWN - 30;

/**
 * Sleeps until the next dawn. Returns the real seconds skipped (for growth and respawn timers,
 * which run on play time).
 */
export function sleepUntilDawn(c: ClockState): number {
  let seconds = 0;
  for (let guard = 0; guard < 8; guard++) {
    const next = nextBoundary(c.minutes);
    seconds += (next - c.minutes) / minutesPerSecond(c.minutes);
    c.minutes = next >= MINUTES_PER_DAY ? next - MINUTES_PER_DAY : next;
    if (c.minutes === DAWN) {
      c.day++;
      break;
    }
  }
  return seconds;
}

/** "6:40 AM" (rounded down to 10 minutes, like a cosy wall clock). */
export function formatClock(minutes: number): string {
  const m = Math.floor(minutes / 10) * 10;
  const h24 = Math.floor(m / 60) % 24;
  const mm = m % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm.toString().padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** A word for the time of day. */
export function partOfDay(minutes: number): 'night' | 'dawn' | 'morning' | 'afternoon' | 'evening' {
  const h = minutes / 60;
  if (h < 5 || h >= 21) return 'night';
  if (h < 7) return 'dawn';
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

export type ClockSave = { day: number; minutes: number };

export function serializeClock(c: ClockState): ClockSave {
  return { day: c.day, minutes: Math.round(c.minutes * 100) / 100 };
}

export function deserializeClock(data: unknown): ClockState {
  const c = createClock();
  if (!data || typeof data !== 'object') return c;
  const { day, minutes } = data as { day?: unknown; minutes?: unknown };
  if (typeof day === 'number' && Number.isFinite(day) && day >= 1) c.day = Math.floor(day);
  if (typeof minutes === 'number' && Number.isFinite(minutes))
    c.minutes = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return c;
}
