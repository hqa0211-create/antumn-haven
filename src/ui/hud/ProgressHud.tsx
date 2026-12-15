import { useState } from 'preact/hooks';
import { ANIMALS } from '../../data/animals';
import { ITEMS } from '../../data/items';
import type { ShopEntry } from '../../data/market';
import type {
  CompletionCard,
  DailyView,
  ProgressionFeature,
  QuestView,
} from '../../game/features/ProgressionFeature';
import { ItemIcon } from '../components/ItemIcon';

/** A gold coin. */
export function CoinIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" class="coin-icon">
      <circle cx="12" cy="12" r="10" fill="#f5c451" stroke="#a8741e" stroke-width="1.6" />
      <circle cx="12" cy="12" r="6.6" fill="none" stroke="#d9a033" stroke-width="1.3" />
      <path
        d="M12 8.2 l1.2 2.5 2.7 .4 -2 1.9 .5 2.7 -2.4 -1.3 -2.4 1.3 .5 -2.7 -2 -1.9 2.7 -.4z"
        fill="#fff1b8"
      />
    </svg>
  );
}

export function CoinChip({ coins }: { coins: number }) {
  return (
    <div class="coin-chip" aria-label={`${coins} coins`}>
      <CoinIcon />
      <b>{coins}</b>
    </div>
  );
}

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <span class="quest__bar" aria-hidden="true">
      <i style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
    </span>
  );
}

/** The active starter quest and today's objectives (tap to fold the list away). */
export function QuestTracker({
  quest,
  dailies,
}: {
  quest: QuestView | null;
  dailies: readonly DailyView[];
}) {
  // Phones start with the list folded away (it would cover the joystick); tap to unfold.
  const [open, setOpen] = useState(
    () => typeof matchMedia !== 'function' || !matchMedia('(max-height: 500px)').matches,
  );
  const left = dailies.filter((d) => !d.done).length;
  return (
    <button
      type="button"
      class={`quest ${open ? 'quest--open' : ''}`}
      aria-expanded={open}
      aria-label="Quests and today’s jobs"
      onClick={() => setOpen((o) => !o)}
    >
      {quest ? (
        <span class="quest__main">
          <span class="quest__title">
            <b>{quest.title}</b>
            <small>
              {quest.progress}/{quest.count}
            </small>
          </span>
          {open && <span class="quest__text">{quest.text}</span>}
          <Bar value={quest.progress} max={quest.count} />
        </span>
      ) : (
        <span class="quest__main">
          <span class="quest__title">
            <b>Valley settled in</b>
          </span>
        </span>
      )}
      {dailies.length > 0 &&
        (open ? (
          <span class="quest__dailies">
            <span class="quest__head">Today’s jobs</span>
            {dailies.map((d, i) => (
              <span key={i} class={`daily ${d.done ? 'daily--done' : ''}`}>
                <span class="daily__check" aria-hidden="true">
                  {d.done ? '✓' : ''}
                </span>
                <span class="daily__text">{d.text}</span>
                <small>{d.done ? 'done' : `${d.progress}/${d.count}`}</small>
                <span class="daily__reward">
                  <CoinIcon size={12} />
                  {d.reward}
                </span>
              </span>
            ))}
          </span>
        ) : (
          <span class="quest__summary">
            {left ? `${left} job${left > 1 ? 's' : ''} left today` : 'All jobs done today'}
          </span>
        ))}
    </button>
  );
}

export function CompletionCardView({
  card,
  onClose,
}: {
  card: CompletionCard;
  onClose: () => void;
}) {
  const label =
    card.kind === 'quest' ? 'Quest complete' : card.kind === 'daily' ? 'Job done' : 'Busy day!';
  return (
    <button
      type="button"
      class={`done-card done-card--${card.kind}`}
      onClick={onClose}
      aria-live="polite"
    >
      <small>{label}</small>
      <b>{card.title}</b>
      <span class="done-card__reward">
        <CoinIcon size={18} />+{card.reward.coins}
        {card.reward.items?.map((it) => (
          <span key={it.item} class="done-card__item">
            <ItemIcon item={it.item} size={18} />+{it.qty}
          </span>
        ))}
      </span>
    </button>
  );
}

const SECTION_NAMES = { seeds: 'Seeds', supplies: 'Supplies', animals: 'Animals' } as const;

function goodsIcon(e: ShopEntry) {
  if (e.goods.kind === 'item') return <ItemIcon item={e.goods.item} size={30} />;
  return <ItemIcon item={ANIMALS[e.goods.animal].product} size={30} />;
}

function goodsName(e: ShopEntry): string {
  if (e.goods.kind === 'item') return `${ITEMS[e.goods.item].name} ×${e.goods.qty}`;
  const a = ANIMALS[e.goods.animal];
  return e.goods.animal === 'chicken' ? 'Hen' : a.name;
}

function goodsNote(e: ShopEntry): string {
  if (e.note) return e.note;
  if (e.goods.kind === 'animal')
    return `Gives ${ITEMS[ANIMALS[e.goods.animal].product].name.toLowerCase()}`;
  return ITEMS[e.goods.item].description;
}

/** The market stall: buy seeds, supplies and animals; sell the farm's goods. */
export function ShopPanel({ shop, coins }: { shop: ProgressionFeature; coins: number }) {
  const [tab, setTab] = useState<'buy' | 'sell'>('sell');
  // `coins` changes with every trade, so the lists below stay current.
  void coins;
  const buy = shop.buyLines();
  const sell = shop.sellLines();
  const total = sell.reduce((n, l) => n + l.qty * l.price, 0);
  return (
    <div
      class="inventory-panel shop-panel"
      role="dialog"
      aria-label="Market stall"
      data-allow-scroll
    >
      <header>
        <strong>Market stall</strong>
        <span class="shop-panel__coins">
          <CoinIcon size={20} /> {coins}
        </span>
        <button type="button" class="btn btn--small" onClick={() => shop.closeShop()}>
          Close
        </button>
      </header>
      <div class="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sell'}
          class={`tab ${tab === 'sell' ? 'tab--on' : ''}`}
          onClick={() => setTab('sell')}
        >
          Sell
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'buy'}
          class={`tab ${tab === 'buy' ? 'tab--on' : ''}`}
          onClick={() => setTab('buy')}
        >
          Buy
        </button>
      </div>
      {tab === 'sell' ? (
        sell.length ? (
          <ul class="shop-list">
            {sell.map((l) => (
              <li key={l.item} class="shop-row">
                <ItemIcon item={l.item} size={30} />
                <span class="shop-row__name">
                  <b>{ITEMS[l.item].name}</b>
                  <small>
                    ×{l.qty} · <CoinIcon size={11} /> {l.price} each
                  </small>
                </span>
                <button
                  type="button"
                  class="btn btn--small"
                  onClick={() => shop.sell(l.item, false)}
                >
                  Sell 1
                </button>
                {l.qty > 1 && (
                  <button
                    type="button"
                    class="btn btn--small btn--primary"
                    onClick={() => shop.sell(l.item, true)}
                  >
                    All · {l.qty * l.price}
                  </button>
                )}
              </li>
            ))}
            <li class="shop-total">
              Everything is worth <CoinIcon size={13} /> {total}
            </li>
          </ul>
        ) : (
          <p class="inventory-info">
            Nothing to sell yet. The merchant buys crops, fish, eggs, milk, wool, berries, wood and
            stone.
          </p>
        )
      ) : (
        <div class="shop-list">
          {(['seeds', 'supplies', 'animals'] as const).map((section) => (
            <section key={section}>
              <h4>{SECTION_NAMES[section]}</h4>
              <ul>
                {buy
                  .filter((l) => l.entry.section === section)
                  .map((l) => (
                    <li key={l.entry.id} class={`shop-row ${l.blocked ? 'shop-row--blocked' : ''}`}>
                      {goodsIcon(l.entry)}
                      <span class="shop-row__name">
                        <b>{goodsName(l.entry)}</b>
                        <small>{l.blocked ?? goodsNote(l.entry)}</small>
                      </span>
                      <button
                        type="button"
                        class="btn btn--small btn--primary"
                        aria-disabled={l.blocked !== null}
                        onClick={() => shop.buy(l.entry.id)}
                      >
                        <CoinIcon size={13} /> {l.entry.price}
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
