import { useState } from 'preact/hooks';
import {
  BUILD_CATEGORIES,
  type BuildableId,
  BUILDABLE_IDS,
  BUILDABLES,
  type BuildCategory,
  type Cost,
  SNAP_NAMES,
  type SnapMode,
} from '../../data/buildings';
import { ITEMS } from '../../data/items';
import type { BuildHud, BuildingFeature, ChestView } from '../../game/features/BuildingFeature';
import type { ItemStack } from '../../gameplay/inventory/inventory.state';
import { BuildIcon } from '../components/BuildIcon';
import { ItemIcon } from '../components/ItemIcon';

/**
 * The building HUD: a banner while build mode is on, the build menu (a bottom sheet of cards by
 * category, with costs), the placement bar (rotate, grid, build, cancel), the selection bar for
 * placed structures (move, rotate, open, take down), and the storage chest panel.
 */

function CostChips({ cost, missing }: { cost: readonly Cost[]; missing: readonly Cost[] }) {
  return (
    <span class="cost">
      {cost.map((c) => {
        const short = missing.some((m) => m.item === c.item);
        return (
          <span key={c.item} class={`cost__chip ${short ? 'cost__chip--short' : ''}`}>
            <ItemIcon item={c.item} size={18} />
            {c.qty}
          </span>
        );
      })}
    </span>
  );
}

export function BuildBanner({ hud }: { hud: BuildHud }) {
  const tip =
    hud.kind === 'placing'
      ? hud.moving
        ? 'Moving: drag it, steer with the left stick, or tap the ground'
        : 'Drag the piece, steer it with the left stick, or tap where it should go'
      : hud.kind === 'selected'
        ? 'Move it, turn it or take it down'
        : 'Pick something to build, or tap a structure to change it';
  return (
    <div class="build-banner" aria-live="polite">
      <span class="build-banner__title">
        <ItemIcon item="hammer" size={20} />
        Build mode
        {hud.kind === 'placing' && hud.zone && <em>· {hud.zone}</em>}
      </span>
      <span class="build-banner__tip">{tip}</span>
    </div>
  );
}

export interface BuildMenuProps {
  readonly building: BuildingFeature;
  /** The bag (re-renders the menu when resources change). */
  readonly slots: readonly (ItemStack | null)[];
  readonly onClose: () => void;
}

export function BuildMenu({ building, slots, onClose }: BuildMenuProps) {
  const [category, setCategory] = useState<BuildCategory>('buildings');
  // `slots` changes whenever the bag does, so the costs below stay current.
  void slots;
  const ids = BUILDABLE_IDS.filter((id) => BUILDABLES[id].category === category);
  return (
    <div class="build-menu" role="dialog" aria-label="Build menu">
      <div class="build-menu__head">
        <div class="build-tabs" role="tablist">
          {BUILD_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === category}
              class={`build-tab ${c.id === category ? 'build-tab--on' : ''}`}
              onClick={() => setCategory(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
        <button type="button" class="btn btn--small build-menu__done" onClick={onClose}>
          Done
        </button>
      </div>
      <div class="build-cards" data-allow-scroll-x>
        {ids.map((id) => (
          <BuildCard key={id} id={id} building={building} />
        ))}
      </div>
    </div>
  );
}

function BuildCard({ id, building }: { id: BuildableId; building: BuildingFeature }) {
  const def = BUILDABLES[id];
  const missing = building.missing(id);
  const built = building.count(id);
  return (
    <button
      type="button"
      class={`build-card ${missing.length ? 'build-card--short' : ''}`}
      aria-label={`${def.name}. ${def.cost.map((c) => `${c.qty} ${ITEMS[c.item].name}`).join(', ')}${missing.length ? '. Not enough materials' : ''}`}
      onClick={() => building.choose(id)}
    >
      <span class="build-card__icon">
        <BuildIcon type={id} size={54} />
        {built > 0 && <span class="build-card__count">×{built}</span>}
      </span>
      <span class="build-card__name">{def.name}</span>
      <CostChips cost={def.cost} missing={missing} />
    </button>
  );
}

export interface PlacementBarProps {
  readonly hud: Extract<BuildHud, { kind: 'placing' }>;
  readonly snap: SnapMode;
  readonly building: BuildingFeature;
}

export function PlacementBar({ hud, snap, building }: PlacementBarProps) {
  const def = BUILDABLES[hud.type];
  return (
    <div class="place-bar">
      <div
        class={`place-status ${hud.valid ? 'place-status--ok' : 'place-status--bad'}`}
        role="status"
      >
        <BuildIcon type={hud.type} size={26} />
        <b>{def.name}</b>
        <span>{hud.valid ? (hud.moving ? 'Fits here' : 'Ready to build') : hud.message}</span>
      </div>
      <div class="place-controls">
        <button
          type="button"
          class="round-btn round-btn--cancel"
          aria-label="Cancel"
          onClick={() => building.cancel()}
        >
          <span class="glyph glyph--x" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="round-btn"
          aria-label="Turn left"
          onClick={() => building.rotate(1)}
        >
          <span class="glyph glyph--turn-left" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="round-btn"
          aria-label="Turn right"
          onClick={() => building.rotate(-1)}
        >
          <span class="glyph glyph--turn-right" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="snap-btn"
          aria-label={`Placement grid: ${SNAP_NAMES[snap]}. Tap to change`}
          onClick={() => building.cycleSnap()}
        >
          <span
            class={`glyph glyph--grid ${snap === 'free' ? 'glyph--grid-free' : ''}`}
            aria-hidden="true"
          />
          <span class="snap-btn__label">
            <small>Grid</small>
            {SNAP_NAMES[snap]}
          </span>
        </button>
        <button
          type="button"
          class={`confirm-btn ${hud.valid ? 'confirm-btn--ok' : ''}`}
          aria-label={hud.moving ? 'Place here' : `Build ${def.name}`}
          aria-disabled={!hud.valid}
          onClick={() => building.confirm()}
        >
          <span class="glyph glyph--check" aria-hidden="true" />
          <span class="confirm-btn__text">
            {hud.moving ? 'Place' : 'Build'}
            {!hud.moving && <CostChips cost={def.cost} missing={hud.missing} />}
          </span>
        </button>
      </div>
    </div>
  );
}

export interface SelectionBarProps {
  readonly hud: Extract<BuildHud, { kind: 'selected' }>;
  readonly building: BuildingFeature;
}

export function SelectionBar({ hud, building }: SelectionBarProps) {
  const def = BUILDABLES[hud.type];
  const [confirming, setConfirming] = useState<number | null>(null);
  const big = def.category === 'buildings';
  const askFirst = big && confirming !== hud.id;
  return (
    <div class="select-bar">
      <div class="place-status place-status--info">
        <BuildIcon type={hud.type} size={26} />
        <b>{def.name}</b>
        <span>
          {hud.isChest && !hud.chestEmpty
            ? 'Holding your things'
            : `Take down for ${def.cost.map((c) => `${c.qty} ${ITEMS[c.item].name.toLowerCase()}`).join(', ')}`}
        </span>
      </div>
      <div class="place-controls">
        <button type="button" class="pill-btn" onClick={() => building.startMove()}>
          <span class="glyph glyph--move" aria-hidden="true" />
          Move
        </button>
        <button type="button" class="pill-btn" onClick={() => building.rotate(1)}>
          <span class="glyph glyph--turn-left" aria-hidden="true" />
          Turn
        </button>
        {hud.isChest && (
          <button type="button" class="pill-btn" onClick={() => building.openSelected()}>
            <span class="glyph glyph--open" aria-hidden="true" />
            Open
          </button>
        )}
        <button
          type="button"
          class={`pill-btn pill-btn--danger ${!askFirst && big ? 'pill-btn--armed' : ''}`}
          onClick={() => {
            if (askFirst) setConfirming(hud.id);
            else {
              setConfirming(null);
              building.removeSelected();
            }
          }}
        >
          <span class="glyph glyph--x" aria-hidden="true" />
          {askFirst ? 'Take down' : big ? 'Tap to confirm' : 'Take down'}
        </button>
        <button type="button" class="pill-btn pill-btn--done" onClick={() => building.cancel()}>
          Done
        </button>
      </div>
    </div>
  );
}

export interface ChestPanelProps {
  readonly view: ChestView;
  readonly building: BuildingFeature;
}

export function ChestPanel({ view, building }: ChestPanelProps) {
  const grid = (slots: readonly (ItemStack | null)[], fromChest: boolean) => (
    <div class={`chest-grid ${fromChest ? 'chest-grid--chest' : ''}`}>
      {slots.map((s, i) => (
        <button
          key={i}
          type="button"
          class={`slot ${s ? '' : 'slot--empty'}`}
          aria-label={
            s ? `${ITEMS[s.item].name} × ${s.qty}: ${fromChest ? 'take' : 'store'}` : 'Empty slot'
          }
          onClick={() => s && building.transfer(fromChest, i)}
        >
          {s && <ItemIcon item={s.item} size={32} />}
          {s && s.qty > 1 && <span class="slot__qty">{s.qty}</span>}
        </button>
      ))}
    </div>
  );
  return (
    <div class="chest-panel" role="dialog" aria-label="Storage chest" data-allow-scroll>
      <header>
        <BuildIcon type="storageChest" size={30} />
        <strong>Storage Chest</strong>
        <span class="chest-panel__hint">Tap an item to move it across</span>
        <button type="button" class="btn btn--small" onClick={() => building.closeChest()}>
          Close
        </button>
      </header>
      <div class="chest-panel__cols">
        <section>
          <h3>
            Chest
            <button
              type="button"
              class="btn btn--small btn--ghost"
              onClick={() => building.transferAll(false)}
            >
              Take all
            </button>
          </h3>
          {grid(view.chest, true)}
        </section>
        <section>
          <h3>
            Satchel
            <button
              type="button"
              class="btn btn--small btn--ghost"
              onClick={() => building.transferAll(true)}
            >
              Store all
            </button>
          </h3>
          {grid(view.bag, false)}
        </section>
      </div>
    </div>
  );
}
