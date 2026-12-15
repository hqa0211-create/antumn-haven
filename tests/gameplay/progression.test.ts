import { describe, expect, it } from 'vitest';
import { STARTING_COINS, sellPrice } from '@/data/market';
import { DAILIES_PER_DAY, DAILY_SWEEP_BONUS, STARTER_QUESTS } from '@/data/quests';
import {
  activeQuest,
  amountFor,
  createProgression,
  deserializeProgression,
  recordEvent,
  rollDailies,
  serializeProgression,
  spend,
} from '@/gameplay/progression/progression.system';

describe('progression', () => {
  it('starts with some coins and the first starter quest', () => {
    const s = createProgression();
    expect(s.coins).toBe(STARTING_COINS);
    expect(activeQuest(s)?.id).toBe(STARTER_QUESTS[0]!.id);
  });

  it('counts matching events only', () => {
    expect(
      amountFor({ event: 'gather', item: 'wood' }, { type: 'gather', item: 'wood', qty: 3 }),
    ).toBe(3);
    expect(
      amountFor({ event: 'gather', item: 'wood' }, { type: 'gather', item: 'stone', qty: 3 }),
    ).toBe(0);
    expect(
      amountFor(
        { event: 'harvest', category: 'crop' },
        { type: 'harvest', item: 'carrotSeeds', qty: 1 },
      ),
    ).toBe(0);
    expect(
      amountFor({ event: 'harvest', category: 'crop' }, { type: 'harvest', item: 'corn', qty: 2 }),
    ).toBe(2);
    expect(amountFor({ event: 'pet', measure: 'times' }, { type: 'pet' })).toBe(1);
    expect(
      amountFor(
        { event: 'sell', measure: 'coins' },
        { type: 'sell', item: 'egg', qty: 2, coins: 24 },
      ),
    ).toBe(24);
  });

  it('completes a quest, pays the reward and moves to the next', () => {
    const s = createProgression();
    const q = STARTER_QUESTS[0]!;
    expect(recordEvent(s, { type: 'gather', item: 'wood', qty: q.goal.count - 1 })).toHaveLength(0);
    const done = recordEvent(s, { type: 'gather', item: 'wood', qty: 5 });
    expect(done[0]).toMatchObject({ kind: 'quest', title: q.title });
    expect(s.coins).toBe(STARTING_COINS + q.reward.coins);
    expect(s.quest).toBe(1);
    expect(s.questProgress).toBe(0);
  });

  it('draws the same daily jobs for the same day, and new ones the next day', () => {
    const a = createProgression();
    const b = createProgression();
    expect(rollDailies(a, 3)).toBe(true);
    rollDailies(b, 3);
    expect(a.dailies).toEqual(b.dailies);
    expect(a.dailies).toHaveLength(DAILIES_PER_DAY);
    expect(new Set(a.dailies.map((d) => d.id)).size).toBe(DAILIES_PER_DAY);
    expect(rollDailies(a, 3)).toBe(false);
    expect(rollDailies(a, 4)).toBe(true);
  });

  it('pays for each finished job and a bonus for finishing them all', () => {
    const s = createProgression();
    s.quest = STARTER_QUESTS.length; // chain done: only dailies count
    s.dailies = [
      { id: 'pet', count: 2, progress: 0, done: false },
      { id: 'fish', count: 1, progress: 0, done: false },
    ];
    s.day = 1;
    const coins = s.coins;
    recordEvent(s, { type: 'pet' });
    expect(recordEvent(s, { type: 'pet' })).toHaveLength(1);
    const last = recordEvent(s, { type: 'catch', item: 'perch' });
    expect(last.map((c) => c.kind)).toEqual(['daily', 'sweep']);
    expect(s.coins).toBeGreaterThan(coins + DAILY_SWEEP_BONUS);
    expect(recordEvent(s, { type: 'pet' })).toHaveLength(0);
  });

  it('spends only what the player has', () => {
    const s = createProgression();
    expect(spend(s, s.coins + 1)).toBe(false);
    expect(spend(s, 10)).toBe(true);
    expect(s.coins).toBe(STARTING_COINS - 10);
  });

  it('prices goods: tools and seeds are not bought by the merchant', () => {
    expect(sellPrice('axe')).toBeNull();
    expect(sellPrice('carrotSeeds')).toBeNull();
    expect(sellPrice('pumpkin')).toBeGreaterThan(sellPrice('carrot')!);
    expect(sellPrice('goldenKoi')).toBeGreaterThan(sellPrice('perch')!);
  });

  it('round-trips through the save and repairs bad data', () => {
    const s = createProgression();
    rollDailies(s, 2);
    s.dailies[0]!.progress = 1;
    s.coins = 345;
    s.quest = 2;
    s.questProgress = 1;
    const back = deserializeProgression(JSON.parse(JSON.stringify(serializeProgression(s))));
    expect(back).toEqual(s);
    const bad = deserializeProgression({ coins: -5, quest: 999, dailies: [['nope', 1, 0, false]] });
    expect(bad.coins).toBe(0);
    expect(bad.quest).toBe(STARTER_QUESTS.length);
    expect(bad.dailies).toHaveLength(0);
  });
});
