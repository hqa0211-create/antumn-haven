import { signal } from '@preact/signals';
import type { PlayerController } from '../../actors/player/PlayerController';
import type { AudioManager } from '../../audio/AudioManager';
import { ANIMALS, type AnimalKind } from '../../data/animals';
import { type ItemId, ITEMS } from '../../data/items';
import { ANIMAL_LIMITS, SHOP, type ShopEntry, sellPrice } from '../../data/market';
import { type GameEvent, STARTER_QUESTS } from '../../data/quests';
import type { InventoryState } from '../../gameplay/inventory/inventory.state';
import {
  addItem,
  countItem,
  removeItem,
  spaceFor,
} from '../../gameplay/inventory/inventory.system';
import {
  activeQuest,
  amountFor,
  dailyTemplate,
  type Completion,
  dailyReward,
  dailyText,
  deserializeProgression,
  earn,
  type ProgressionSave,
  type ProgressionState,
  recordEvent,
  rollDailies,
  serializeProgression,
  spend,
} from '../../gameplay/progression/progression.system';
import type { SaveData } from '../../save/schema';
import { MARKET, marketFront } from '../../world/layout/valley';

export interface QuestView {
  readonly title: string;
  readonly text: string;
  readonly progress: number;
  readonly count: number;
  /** 1-based number in the starter chain, and the chain's length. */
  readonly index: number;
  readonly total: number;
}

export interface DailyView {
  readonly text: string;
  readonly progress: number;
  readonly count: number;
  readonly reward: number;
  readonly done: boolean;
}

/** The card that slides in when a quest or objective is completed. */
export interface CompletionCard extends Completion {
  readonly id: number;
}

/** One line in the shop's Sell list. */
export interface SellLine {
  readonly item: ItemId;
  readonly qty: number;
  readonly price: number;
}

/** One line in the shop's Buy list. */
export interface BuyLine {
  readonly entry: ShopEntry;
  /** Why it can't be bought right now (null = it can). */
  readonly blocked: string | null;
}

export interface ProgressionDeps {
  readonly player: PlayerController;
  readonly audio: AudioManager;
  readonly inventory: InventoryState;
  readonly save: SaveData | null;
  readonly say: (text: string) => void;
  readonly inventoryChanged: () => void;
  /** Animal purchases: how many there are, room for hens, and adding one. */
  readonly animals: {
    readonly count: (kind: AnimalKind) => number;
    readonly chickenRoom: () => number;
    readonly adopt: (kind: AnimalKind) => boolean;
  };
}

const SHOP_REACH = 3.4;

/**
 * Coins, the starter quests, the day's objectives and the village market (buy and sell) in the
 * running game. Every feature reports what the player does here as a `GameEvent`.
 */
export class ProgressionFeature {
  readonly coins = signal(0);
  readonly quest = signal<QuestView | null>(null);
  readonly dailies = signal<readonly DailyView[]>([]);
  readonly card = signal<CompletionCard | null>(null);
  /** Standing at the market counter. */
  readonly atMarket = signal(false);
  readonly shopOpen = signal(false);
  readonly state: ProgressionState;
  private changes = 0;
  private cardId = 0;
  private cardQueue: CompletionCard[] = [];
  private cardTimer: ReturnType<typeof setTimeout> | undefined;
  private autoShop = false;

  constructor(private readonly d: ProgressionDeps) {
    this.state = deserializeProgression(d.save?.progression ?? null);
    this.publish();
  }

  get revision(): number {
    return this.changes;
  }

  /** A new day (or the game loading on a day without objectives): draw the day's jobs. */
  startDay(day: number, announce: boolean): void {
    if (!rollDailies(this.state, day)) return;
    this.changes++;
    this.publish();
    if (announce) this.d.say('New jobs for today — see the list under the clock');
  }

  /** Something happened in the world: count it towards quests and objectives. */
  record(e: GameEvent): void {
    const s = this.state;
    const q = activeQuest(s);
    // Only re-render the HUD when a visible counter can move.
    const counts =
      (q !== null && amountFor(q.goal, e) > 0) ||
      s.dailies.some((d) => {
        const t = dailyTemplate(d.id);
        return !d.done && t !== null && amountFor(t.goal, e) > 0;
      });
    const done = recordEvent(s, e);
    if (counts) this.changes++;
    for (const c of done) this.complete(c);
    if (counts || done.length) this.publish();
  }

  private complete(c: Completion): void {
    this.changes++;
    for (const it of c.reward.items ?? []) {
      const added = addItem(this.d.inventory, it.item, it.qty);
      if (added < it.qty) this.d.say('Your bag is full: some of the reward was left behind');
    }
    if (c.reward.items?.length) this.d.inventoryChanged();
    this.d.audio.play('questDone');
    this.cardQueue.push({ ...c, id: ++this.cardId });
    if (!this.card.value) this.nextCard();
  }

  private nextCard(): void {
    clearTimeout(this.cardTimer);
    const next = this.cardQueue.shift() ?? null;
    this.card.value = next;
    if (next) this.cardTimer = setTimeout(() => this.nextCard(), 3400);
  }

  dismissCard(): void {
    this.nextCard();
  }

  private publish(): void {
    const s = this.state;
    this.coins.value = s.coins;
    const q = activeQuest(s);
    this.quest.value = q && {
      title: q.title,
      text: q.text,
      progress: s.questProgress,
      count: q.goal.count,
      index: s.quest + 1,
      total: STARTER_QUESTS.length,
    };
    this.dailies.value = s.dailies.map((d) => ({
      text: dailyText(d),
      progress: d.progress,
      count: d.count,
      reward: dailyReward(d),
      done: d.done,
    }));
  }

  // ---------------------------------------------------------------- the market

  step(): void {
    const p = this.d.player;
    const f = marketFront();
    const at = Math.hypot(p.x - f.x, p.z - f.z) < SHOP_REACH;
    if (at !== this.atMarket.value) this.atMarket.value = at;
    if (this.shopOpen.value && !at) this.closeShop();
    if (this.autoShop) {
      if (at) {
        this.autoShop = false;
        p.cancelMoveTo();
        p.faceToward(MARKET.x, MARKET.z);
        this.openShop();
      } else if (!p.moveTarget) this.autoShop = false;
    }
  }

  /** A tap near the stall walks to the counter and opens the shop. */
  handleTap(x: number, z: number): boolean {
    if (Math.hypot(x - MARKET.x, z - MARKET.z) > 2.6) return false;
    const f = marketFront();
    if (this.atMarket.value) {
      this.d.player.faceToward(MARKET.x, MARKET.z);
      this.openShop();
    } else {
      this.autoShop = true;
      this.d.player.moveTo(f.x, f.z);
    }
    return true;
  }

  clearAuto(): void {
    this.autoShop = false;
  }

  openShop(): void {
    if (this.shopOpen.value) return;
    this.shopOpen.value = true;
    this.d.audio.play('shop');
  }

  closeShop(): void {
    if (!this.shopOpen.value) return;
    this.shopOpen.value = false;
    this.d.audio.play('chestClose', 0.6);
  }

  /** The action button at the counter. */
  press(): void {
    if (this.shopOpen.value) this.closeShop();
    else this.openShop();
  }

  buyLines(): BuyLine[] {
    return SHOP.map((entry) => ({ entry, blocked: this.whyNot(entry) }));
  }

  private whyNot(entry: ShopEntry): string | null {
    if (entry.price > this.state.coins) return 'Not enough coins';
    const g = entry.goods;
    if (g.kind === 'item')
      return spaceFor(this.d.inventory, g.item) < g.qty ? 'Satchel full' : null;
    if (g.animal === 'chicken')
      return this.d.animals.chickenRoom() > 0 ? null : 'Coops full — build another';
    const limit = ANIMAL_LIMITS[g.animal];
    return this.d.animals.count(g.animal) >= limit
      ? `The ${g.animal === 'duck' ? 'pond' : 'pasture'} is full`
      : null;
  }

  buy(id: string): void {
    const entry = SHOP.find((e) => e.id === id);
    if (!entry) return;
    const why = this.whyNot(entry);
    if (why) {
      this.d.audio.play('deny');
      this.d.say(why);
      return;
    }
    const g = entry.goods;
    if (g.kind === 'item') {
      spend(this.state, entry.price);
      addItem(this.d.inventory, g.item, g.qty);
      this.d.inventoryChanged();
      this.d.say(`Bought ${g.qty} ${ITEMS[g.item].name}`);
    } else {
      if (!this.d.animals.adopt(g.animal)) {
        this.d.audio.play('deny');
        this.d.say('There’s no room for it');
        return;
      }
      spend(this.state, entry.price);
      const where =
        g.animal === 'duck'
          ? 'on Mirror Lake'
          : g.animal === 'chicken'
            ? 'in a coop'
            : 'in the pasture';
      this.d.say(`A new ${ANIMALS[g.animal].name.toLowerCase()} is waiting ${where}!`);
    }
    this.d.audio.play('coin');
    this.changes++;
    this.record({ type: 'buy', id: entry.id, coins: entry.price });
    this.publish();
  }

  /** What the merchant would buy from the bag (grouped by item). */
  sellLines(): SellLine[] {
    const seen = new Map<ItemId, number>();
    for (const s of this.d.inventory.slots) {
      if (!s || sellPrice(s.item) === null) continue;
      seen.set(s.item, (seen.get(s.item) ?? 0) + s.qty);
    }
    return [...seen].map(([item, qty]) => ({ item, qty, price: sellPrice(item)! }));
  }

  sell(item: ItemId, all: boolean): void {
    const price = sellPrice(item);
    const have = countItem(this.d.inventory, item);
    if (price === null || have < 1) return;
    const qty = all ? have : 1;
    if (!removeItem(this.d.inventory, item, qty)) return;
    const removed = qty;
    const coins = removed * price;
    earn(this.state, coins);
    this.d.audio.play('coin');
    this.d.inventoryChanged();
    this.changes++;
    this.record({ type: 'sell', item, qty: removed, coins });
    this.publish();
  }

  serialize(): { progression: ProgressionSave } {
    return { progression: serializeProgression(this.state) };
  }

  dispose(): void {
    clearTimeout(this.cardTimer);
  }
}
