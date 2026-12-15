import { useEffect, useRef, useState } from 'preact/hooks';
import {
  FISH,
  FISH_IDS,
  HABITAT_NAMES,
  MAX_STRAIN,
  RARITY_NAMES,
  type Rarity,
} from '../../data/fish';
import type { CatchCard, FishingFeature } from '../../game/features/FishingFeature';
import type { JournalEntry } from '../../gameplay/fishing/fishing.state';
import { markerAt, zoneCenter } from '../../gameplay/fishing/fishing.system';
import { fishIcon, ItemIcon } from '../components/ItemIcon';

/**
 * A full-screen touch area while a fish bites or fights: tapping anywhere hooks or pulls, so
 * the player never has to aim for a button. It sits under the other HUD buttons.
 */
export function FishTapArea({ onTap }: { onTap: () => void }) {
  return (
    <div
      class="fish-tap-area"
      onPointerDown={(e) => {
        e.preventDefault();
        onTap();
      }}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}

const RARE_LABEL: Partial<Record<Rarity, string>> = {
  rare: 'A rare fish!',
  legendary: 'Something legendary!',
};

/** Cues for each stage: waiting hint, the bite alert, the catch meter. */
export function FishingCues({ fishing }: { fishing: FishingFeature }) {
  const stage = fishing.stage.value;
  const rarity = fishing.hooked.value;
  if (stage === 'waiting')
    return <div class="fish-hint">Wait for the bobber to go under, then tap!</div>;
  if (stage === 'bite')
    return (
      <div class="fish-bite" aria-live="assertive">
        <span class="fish-bite__mark">!</span>
        <span>Tap now!</span>
      </div>
    );
  if (stage === 'reeling') return <CatchMeter fishing={fishing} rarity={rarity} />;
  return null;
}

/**
 * The timing meter: the marker sweeps across; tap while it's in the green (gold centre =
 * perfect). Pips show the pulls still needed, the line icons the strain left before it snaps.
 * The marker is moved straight in the DOM every frame (no re-render).
 */
function CatchMeter({ fishing, rarity }: { fishing: FishingFeature; rarity: Rarity | null }) {
  const zone = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const [counts, setCounts] = useState({ progress: 0, pulls: 3, strain: 0 });

  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      const m = fishing.meter;
      if (m && zone.current && marker.current) {
        const c = zoneCenter(m);
        zone.current.style.left = `${(c - m.width / 2) * 100}%`;
        zone.current.style.width = `${m.width * 100}%`;
        marker.current.style.left = `${markerAt(m) * 100}%`;
        const key = `${m.progress}/${m.pulls}/${m.strain}`;
        if (key !== last) {
          last = key;
          setCounts({ progress: m.progress, pulls: m.pulls, strain: m.strain });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fishing]);

  return (
    <div class={`catch-meter catch-meter--${rarity ?? 'common'}`} role="group" aria-label="Catch">
      <div class="catch-meter__top">
        <span class="catch-meter__pips" aria-label={`${counts.progress} of ${counts.pulls} pulls`}>
          {Array.from({ length: counts.pulls }, (_, i) => (
            <i key={i} class={i < counts.progress ? 'on' : ''} />
          ))}
        </span>
        <span class="catch-meter__title">{(rarity && RARE_LABEL[rarity]) ?? 'Fish on!'}</span>
        <span class="catch-meter__line" aria-label={`${MAX_STRAIN - counts.strain} chances left`}>
          {Array.from({ length: MAX_STRAIN }, (_, i) => (
            <i key={i} class={i < MAX_STRAIN - counts.strain ? 'ok' : ''} />
          ))}
        </span>
      </div>
      <div class="catch-meter__bar">
        <div class="catch-meter__zone" ref={zone}>
          <i />
        </div>
        <div class="catch-meter__marker" ref={marker} />
      </div>
      <p class="catch-meter__help">Tap anywhere when the marker is in the green!</p>
    </div>
  );
}

/** The card after a catch: the fish, its size, and what's new. */
export function CatchCardView({ card, onClose }: { card: CatchCard; onClose: () => void }) {
  const def = FISH[card.fish];
  return (
    <button
      type="button"
      key={card.id}
      class={`catch-card catch-card--${def.rarity}`}
      onClick={onClose}
      aria-live="polite"
    >
      {card.journal.isNew && <span class="catch-card__ribbon">New species!</span>}
      <ItemIcon item={card.fish} size={84} />
      <span class="catch-card__text">
        <b>{def.name}</b>
        <span class={`rarity rarity--${def.rarity}`}>{RARITY_NAMES[def.rarity]}</span>
        <span class="catch-card__size">
          {card.size} cm{card.journal.isBest ? ' · Personal best!' : ''}
        </span>
        {!card.kept && <small>Bag full: released</small>}
      </span>
    </button>
  );
}

/** The fish journal: every species, caught or not yet. */
export function JournalPanel({
  journal,
  onClose,
}: {
  journal: ReadonlyMap<string, JournalEntry>;
  onClose: () => void;
}) {
  const caught = FISH_IDS.filter((id) => journal.has(id)).length;
  return (
    <div class="journal-panel" role="dialog" aria-label="Fish journal" data-allow-scroll>
      <header>
        <strong>Fish journal</strong>
        <span class="journal-panel__count">
          {caught} / {FISH_IDS.length} species
        </span>
        <button type="button" class="btn btn--small" onClick={onClose}>
          Close
        </button>
      </header>
      <div class="journal-grid">
        {FISH_IDS.map((id) => {
          const def = FISH[id];
          const e = journal.get(id);
          return (
            <div key={id} class={`journal-card ${e ? '' : 'journal-card--unknown'}`}>
              <svg class="item-icon" width="56" height="56" viewBox="0 0 32 32" aria-hidden="true">
                {fishIcon(id, !e)}
              </svg>
              <span class="journal-card__text">
                <b>{e ? def.name : '???'}</b>
                <span class={`rarity rarity--${def.rarity}`}>{RARITY_NAMES[def.rarity]}</span>
                <small>{HABITAT_NAMES[def.habitat]}</small>
                {e ? (
                  <small>
                    Caught {e.caught} · best {e.best} cm
                  </small>
                ) : (
                  <small>Not caught yet</small>
                )}
              </span>
              {e && <p class="journal-card__desc">{def.description}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
