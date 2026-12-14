import { createRng, randPick } from '../../core/rng';
import { ITEMS } from '../../data/items';
import { STARTING_COINS } from '../../data/market';
import {
  DAILIES_PER_DAY,
  DAILY_POOL,
  DAILY_SWEEP_BONUS,
  type GameEvent,
  type Goal,
  type Reward,
  STARTER_QUESTS,
} from '../../data/quests';

/**
 * Progression: coins, the starter quest chain and the day's objectives. Pure functions on
 * `ProgressionState`; features report what the player did as `GameEvent`s.
 */

export interface DailyState {
  /** Template id from DAILY_POOL. */
  readonly id: string;
  readonly count: number;
  progress: number;
  done: boolean;
}

export interface ProgressionState {
  coins: number;
  /** Index of the active starter quest (STARTER_QUESTS.length = all done). */
  quest: number;
  questProgress: number;
  /** The day the dailies were drawn for (0 = never). */
  day: number;
  dailies: DailyState[];
  sweepDone: boolean;
  /** Coins earned over the whole game. */
  earned: number;
}

export interface Completion {
  readonly kind: 'quest' | 'daily' | 'sweep';
  readonly title: string;
  readonly reward: Reward;
}

export function createProgression(): ProgressionState {
  return {
    coins: STARTING_COINS,
    quest: 0,
    questProgress: 0,
    day: 0,
    dailies: [],
    sweepDone: false,
    earned: 0,
  };
}

/** How much an event adds towards a goal (0 if it doesn't count). */
export function amountFor(goal: Omit<Goal, 'count'>, e: GameEvent): number {
  if (goal.event !== e.type) return 0;
  const item = 'item' in e ? e.item : null;
  if (goal.item && goal.item !== item) return 0;
  if (goal.category && (!item || ITEMS[item].category !== goal.category)) return 0;
  switch (goal.measure ?? 'qty') {
    case 'times':
      return 1;
    case 'coins':
      return 'coins' in e ? e.coins : 0;
    case 'qty':
      return 'qty' in e ? e.qty : 1;
  }
}

export const dailyTemplate = (id: string) => DAILY_POOL.find((t) => t.id === id) ?? null;

export function dailyText(d: DailyState): string {
  return dailyTemplate(d.id)?.text(d.count) ?? '';
}

export function dailyReward(d: DailyState): number {
  const t = dailyTemplate(d.id);
  return t ? Math.max(10, Math.round((t.coinsEach * d.count) / 5) * 5) : 0;
}

/** The active starter quest, or null once the chain is done. */
export const activeQuest = (s: ProgressionState) => STARTER_QUESTS[s.quest] ?? null;

/**
 * Draws the day's objectives (the same for a given day number, so reloading doesn't reroll).
 * Returns true if a new set was drawn.
 */
export function rollDailies(s: ProgressionState, day: number): boolean {
  if (s.day === day && s.dailies.length) return false;
  const rng = createRng(day * 7919 + 17);
  const pool = [...DAILY_POOL];
  const picked: DailyState[] = [];
  while (picked.length < DAILIES_PER_DAY && pool.length) {
    const t = randPick(rng, pool);
    pool.splice(pool.indexOf(t), 1);
    // Later days ask a little more.
    const i = Math.min(
      t.counts.length - 1,
      Math.floor(rng() * t.counts.length) + (day > 6 ? 1 : 0),
    );
    picked.push({ id: t.id, count: t.counts[i]!, progress: 0, done: false });
  }
  s.day = day;
  s.dailies = picked;
  s.sweepDone = false;
  return true;
}

export function earn(s: ProgressionState, coins: number): void {
  if (coins <= 0) return;
  s.coins += coins;
  s.earned += coins;
}

export function spend(s: ProgressionState, coins: number): boolean {
  if (coins > s.coins) return false;
  s.coins -= coins;
  return true;
}

/**
 * Counts an event towards the active quest and today's objectives. Coin rewards are paid
 * here; item rewards are returned for the caller to put in the bag.
 */
export function recordEvent(s: ProgressionState, e: GameEvent): Completion[] {
  const done: Completion[] = [];
  const q = activeQuest(s);
  if (q) {
    const n = amountFor(q.goal, e);
    if (n > 0) {
      s.questProgress = Math.min(q.goal.count, s.questProgress + n);
      if (s.questProgress >= q.goal.count) {
        earn(s, q.reward.coins);
        done.push({ kind: 'quest', title: q.title, reward: q.reward });
        s.quest++;
        s.questProgress = 0;
      }
    }
  }
  for (const d of s.dailies) {
    if (d.done) continue;
    const t = dailyTemplate(d.id);
    if (!t) continue;
    const n = amountFor(t.goal, e);
    if (n <= 0) continue;
    d.progress = Math.min(d.count, d.progress + n);
    if (d.progress >= d.count) {
      d.done = true;
      const coins = dailyReward(d);
      earn(s, coins);
      done.push({ kind: 'daily', title: dailyText(d), reward: { coins } });
    }
  }
  if (!s.sweepDone && s.dailies.length && s.dailies.every((d) => d.done)) {
    s.sweepDone = true;
    earn(s, DAILY_SWEEP_BONUS);
    done.push({
      kind: 'sweep',
      title: 'All of today’s jobs done',
      reward: { coins: DAILY_SWEEP_BONUS },
    });
  }
  return done;
}

// ---------------------------------------------------------------- saving

export interface ProgressionSave {
  readonly coins: number;
  readonly quest: number;
  readonly questProgress: number;
  readonly day: number;
  /** [templateId, count, progress, done] */
  readonly dailies: [string, number, number, boolean][];
  readonly sweepDone: boolean;
  readonly earned: number;
}

export function serializeProgression(s: ProgressionState): ProgressionSave {
  return {
    coins: s.coins,
    quest: s.quest,
    questProgress: s.questProgress,
    day: s.day,
    dailies: s.dailies.map((d) => [d.id, d.count, d.progress, d.done]),
    sweepDone: s.sweepDone,
    earned: s.earned,
  };
}

const int = (v: unknown, min: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.floor(v)) : fallback;

/** Rebuilds progression from a save (null = a new game's). */
export function deserializeProgression(data: unknown): ProgressionState {
  const s = createProgression();
  if (!data || typeof data !== 'object') return s;
  const d = data as Record<string, unknown>;
  s.coins = int(d.coins, 0, STARTING_COINS);
  s.quest = Math.min(int(d.quest, 0, 0), STARTER_QUESTS.length);
  const q = STARTER_QUESTS[s.quest];
  s.questProgress = q ? Math.min(int(d.questProgress, 0, 0), q.goal.count - 1) : 0;
  s.day = int(d.day, 0, 0);
  s.earned = int(d.earned, 0, 0);
  s.sweepDone = d.sweepDone === true;
  if (Array.isArray(d.dailies)) {
    for (const raw of d.dailies) {
      if (!Array.isArray(raw)) continue;
      const [id, count, progress, done] = raw as unknown[];
      if (typeof id !== 'string' || !dailyTemplate(id)) continue;
      const c = int(count, 1, 1);
      s.dailies.push({
        id,
        count: c,
        progress: Math.min(int(progress, 0, 0), c),
        done: done === true,
      });
    }
  }
  return s;
}
