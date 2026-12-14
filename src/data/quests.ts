import type { BuildableId } from './buildings';
import type { ItemCategory, ItemId } from './items';

/**
 * Starter quests (a short chain that walks a new player through everything the valley offers)
 * and the pool daily objectives are drawn from. Data only.
 */

/** Something the player did, reported by the gameplay features. */
export type GameEvent =
  | { readonly type: 'gather'; readonly item: ItemId; readonly qty: number }
  | { readonly type: 'plant'; readonly item: ItemId }
  | { readonly type: 'water' }
  | { readonly type: 'harvest'; readonly item: ItemId; readonly qty: number }
  | { readonly type: 'catch'; readonly item: ItemId }
  | { readonly type: 'build'; readonly structure: BuildableId }
  | { readonly type: 'collect'; readonly item: ItemId; readonly qty: number }
  | { readonly type: 'pet' }
  | { readonly type: 'feed' }
  | { readonly type: 'sell'; readonly item: ItemId; readonly qty: number; readonly coins: number }
  | { readonly type: 'buy'; readonly id: string; readonly coins: number };

export type GameEventType = GameEvent['type'];

/** What counts towards a goal: an event type, optionally narrowed to an item or category. */
export interface Goal {
  readonly event: GameEventType;
  readonly item?: ItemId;
  readonly category?: ItemCategory;
  /** What is added up: quantities (default), events, or coins. */
  readonly measure?: 'qty' | 'times' | 'coins';
  readonly count: number;
}

export interface Reward {
  readonly coins: number;
  readonly items?: readonly { readonly item: ItemId; readonly qty: number }[];
}

export interface QuestDef {
  readonly id: string;
  readonly title: string;
  /** One line: what to do and where. */
  readonly text: string;
  readonly goal: Goal;
  readonly reward: Reward;
}

export const STARTER_QUESTS: readonly QuestDef[] = [
  {
    id: 'firewood',
    title: 'Firewood for the cottage',
    text: 'Chop trees with your axe and gather 6 wood.',
    goal: { event: 'gather', item: 'wood', count: 6 },
    reward: { coins: 20 },
  },
  {
    id: 'stones',
    title: 'Stones for the path',
    text: 'Mine boulders with the pickaxe for 4 stone.',
    goal: { event: 'gather', item: 'stone', count: 4 },
    reward: { coins: 20 },
  },
  {
    id: 'sow',
    title: 'Seeds in the ground',
    text: 'Till, plant and water 3 plots on the farm.',
    goal: { event: 'plant', measure: 'times', count: 3 },
    reward: { coins: 15, items: [{ item: 'wheatSeeds', qty: 4 }] },
  },
  {
    id: 'harvest',
    title: 'First harvest',
    text: 'Harvest 4 crops from the farm.',
    goal: { event: 'harvest', category: 'crop', count: 4 },
    reward: { coins: 30 },
  },
  {
    id: 'herd',
    title: 'Meet the herd',
    text: 'Follow the trail east to the pasture and pet 3 animals.',
    goal: { event: 'pet', measure: 'times', count: 3 },
    reward: { coins: 25, items: [{ item: 'wheat', qty: 3 }] },
  },
  {
    id: 'fresh',
    title: 'Fresh from the farm',
    text: 'Collect 2 animal products: eggs, milk or wool.',
    goal: { event: 'collect', count: 2 },
    reward: { coins: 30 },
  },
  {
    id: 'fishing',
    title: 'Gone fishing',
    text: 'Catch a fish in Mirror Lake or the river.',
    goal: { event: 'catch', measure: 'times', count: 1 },
    reward: { coins: 30 },
  },
  {
    id: 'market',
    title: 'Market day',
    text: 'Sell goods worth 60 coins at the village market stall.',
    goal: { event: 'sell', measure: 'coins', count: 60 },
    reward: { coins: 40 },
  },
  {
    id: 'shopping',
    title: 'Something new',
    text: 'Buy anything from the market stall.',
    goal: { event: 'buy', measure: 'times', count: 1 },
    reward: { coins: 25 },
  },
  {
    id: 'builder',
    title: 'Make it home',
    text: 'Open the hammer menu and build anything on a building plot.',
    goal: { event: 'build', measure: 'times', count: 1 },
    reward: { coins: 60 },
  },
];

/** A template for a daily objective: `count` scales the goal, `coinsEach` the reward. */
export interface DailyTemplate {
  readonly id: string;
  readonly text: (n: number) => string;
  readonly goal: Omit<Goal, 'count'>;
  readonly counts: readonly number[];
  readonly coinsEach: number;
}

export const DAILY_POOL: readonly DailyTemplate[] = [
  {
    id: 'wood',
    text: (n) => `Gather ${n} wood`,
    goal: { event: 'gather', item: 'wood' },
    counts: [8, 10, 12],
    coinsEach: 3,
  },
  {
    id: 'stone',
    text: (n) => `Mine ${n} stone`,
    goal: { event: 'gather', item: 'stone' },
    counts: [5, 6, 8],
    coinsEach: 4,
  },
  {
    id: 'berries',
    text: (n) => `Pick ${n} wild berries`,
    goal: { event: 'gather', item: 'berries' },
    counts: [4, 6],
    coinsEach: 4,
  },
  {
    id: 'harvest',
    text: (n) => `Harvest ${n} crops`,
    goal: { event: 'harvest', category: 'crop' },
    counts: [4, 6, 8],
    coinsEach: 5,
  },
  {
    id: 'water',
    text: (n) => `Water ${n} plots`,
    goal: { event: 'water', measure: 'times' },
    counts: [5, 8],
    coinsEach: 3,
  },
  {
    id: 'fish',
    text: (n) => `Catch ${n} fish`,
    goal: { event: 'catch', measure: 'times' },
    counts: [2, 3],
    coinsEach: 14,
  },
  {
    id: 'collect',
    text: (n) => `Collect ${n} eggs, milk or wool`,
    goal: { event: 'collect' },
    counts: [2, 3, 4],
    coinsEach: 10,
  },
  {
    id: 'pet',
    text: (n) => `Pet ${n} animals`,
    goal: { event: 'pet', measure: 'times' },
    counts: [3, 5],
    coinsEach: 5,
  },
  {
    id: 'feed',
    text: (n) => `Feed ${n} animals some wheat`,
    goal: { event: 'feed', measure: 'times' },
    counts: [2, 3],
    coinsEach: 8,
  },
  {
    id: 'sell',
    text: (n) => `Sell goods worth ${n} coins`,
    goal: { event: 'sell', measure: 'coins' },
    counts: [50, 80, 120],
    coinsEach: 0.4,
  },
];

/** Daily objectives offered each morning. */
export const DAILIES_PER_DAY = 3;
/** Bonus for finishing all of a day's objectives. */
export const DAILY_SWEEP_BONUS = 40;
