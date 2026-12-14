import { describe, expect, it } from 'vitest';
import {
  advanceClock,
  canSleep,
  createClock,
  DAWN,
  deserializeClock,
  formatClock,
  isNightTime,
  MINUTES_PER_DAY,
  NIGHT_SPEEDUP,
  NIGHTFALL,
  SECONDS_PER_DAY_HOUR,
  serializeClock,
  sleepUntilDawn,
} from '@/gameplay/time/time.system';

describe('day and night clock', () => {
  it('starts on day 1 in the morning', () => {
    const c = createClock();
    expect(c.day).toBe(1);
    expect(isNightTime(c.minutes)).toBe(false);
  });

  it('runs an hour of daytime in SECONDS_PER_DAY_HOUR seconds, and nights faster', () => {
    const c = { day: 1, minutes: 9 * 60 };
    advanceClock(c, SECONDS_PER_DAY_HOUR);
    expect(c.minutes).toBeCloseTo(10 * 60, 5);
    const n = { day: 1, minutes: 22 * 60 };
    advanceClock(n, SECONDS_PER_DAY_HOUR / NIGHT_SPEEDUP);
    expect(n.minutes).toBeCloseTo(23 * 60, 5);
  });

  it('starts a new day at dawn, across midnight and segment boundaries', () => {
    const c = { day: 3, minutes: NIGHTFALL - 30 };
    let days = 0;
    for (let i = 0; i < 2000 && days === 0; i++) days += advanceClock(c, 1);
    expect(days).toBe(1);
    expect(c.day).toBe(4);
    expect(c.minutes).toBeGreaterThanOrEqual(DAWN);
    expect(c.minutes).toBeLessThan(DAWN + 5);
  });

  it('lets the player sleep in the evening and wakes them at dawn', () => {
    expect(canSleep(12 * 60)).toBe(false);
    expect(canSleep(19 * 60)).toBe(true);
    expect(canSleep(2 * 60)).toBe(true);
    const c = { day: 2, minutes: 21 * 60 };
    const skipped = sleepUntilDawn(c);
    expect(c.day).toBe(3);
    expect(c.minutes).toBe(DAWN);
    // 9 hours of night at double speed.
    expect(skipped).toBeCloseTo((9 * SECONDS_PER_DAY_HOUR) / NIGHT_SPEEDUP, 5);
  });

  it('sleeping after midnight still wakes the same morning', () => {
    const c = { day: 5, minutes: 1 * 60 };
    sleepUntilDawn(c);
    expect(c.day).toBe(6);
    expect(c.minutes).toBe(DAWN);
  });

  it('formats times for the HUD', () => {
    expect(formatClock(0)).toBe('12:00 AM');
    expect(formatClock(13 * 60 + 47)).toBe('1:40 PM');
    expect(formatClock(MINUTES_PER_DAY - 1)).toBe('11:50 PM');
  });

  it('round-trips through the save and repairs bad data', () => {
    const c = { day: 9, minutes: 845.5 };
    expect(deserializeClock(serializeClock(c))).toEqual(c);
    expect(deserializeClock({ day: -3, minutes: 99999 }).day).toBeGreaterThanOrEqual(1);
    expect(deserializeClock(null)).toEqual(createClock());
  });
});
