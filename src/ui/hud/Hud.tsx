import { useEffect, useState } from 'preact/hooks';
import type { Settings } from '../../app/settings';
import type { Game } from '../../game/Game';
import { QUALITY_LEVELS, QUALITY_PRESETS, type QualitySetting } from '../../render/quality';
import { ZONE_NAMES } from '../../world/zones';
import type { NodeKind } from '../../data/gathering';
import type { ItemId } from '../../data/items';
import { countItem } from '../../gameplay/inventory/inventory.system';
import { BuildIcon } from '../components/BuildIcon';
import { ItemIcon } from '../components/ItemIcon';
import { ActionButton, type ActionView } from './ActionButton';
import { AnimalChip, HeartIcon } from './AnimalChip';
import { ClockChip, MoonIcon } from './ClockChip';
import { BuildBanner, BuildMenu, ChestPanel, PlacementBar, SelectionBar } from './BuildHud';
import { FarmToolbar, PlotChip } from './FarmToolbar';
import { CatchCardView, FishingCues, FishTapArea, JournalPanel } from './FishingHud';
import { Hotbar } from './Hotbar';
import { InventoryPanel } from './InventoryPanel';
import { CoinChip, CoinIcon, CompletionCardView, QuestTracker, ShopPanel } from './ProgressHud';
import { Pickups } from './Pickups';
import { ResourceStrip } from './ResourceStrip';

export interface HudProps {
  readonly game: Game;
  readonly settings: Settings;
  readonly onSettingsChange: (s: Settings) => void;
  readonly onExit: () => void;
  readonly onNewGame: () => void;
}

const QUALITY_OPTIONS: readonly { value: QualitySetting; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  ...QUALITY_LEVELS.map((l) => ({ value: l, label: QUALITY_PRESETS[l].label })),
];

const GATHER_ICON: Record<NodeKind, ItemId> = {
  tree: 'axe',
  rock: 'pickaxe',
  branch: 'branch',
  berryBush: 'berries',
};

/** In-game overlay: area name, controls hint, settings, performance stats. */
export function Hud({ game, settings, onSettingsChange, onExit, onNewGame }: HudProps) {
  const zone = game.zone.value;
  const stats = game.stats.value;
  const hasMoved = game.hasMoved.value;
  const g = game.gathering;
  const slots = g.inventorySlots.value;
  const f = game.farming;
  const focus = game.actionFocus.value;
  const farmAction = f.action.value;
  const gatherTarget = g.target.value;
  const fish = game.fishing;
  const fishAction = fish.action.value;
  const fishStage = fish.stage.value;
  const card = fish.catchCard.value;
  const b = game.building;
  const build = b.hud.value;
  const building = build.kind !== 'off';
  const chest = b.chest.value;
  const snap = b.snap.value;
  const hasHammer = slots.some((s) => s?.item === 'hammer');
  const clock = game.dayNight.view.value;
  const sleeping = game.sleeping.value;
  const animal = game.animals.target.value;
  const pr = game.progression;
  const coins = pr.coins.value;
  const quest = pr.quest.value;
  const dailies = pr.dailies.value;
  const doneCard = pr.card.value;
  const shopOpen = pr.shopOpen.value;
  const selectedSlot = game.hotbar.selected.value;
  const action: ActionView | null = building
    ? null
    : focus === 'sleep'
      ? { icon: 'hammer', node: <MoonIcon />, verb: 'Sleep', ready: true }
      : focus === 'chest'
        ? {
            icon: 'hammer',
            node: <BuildIcon type="storageChest" size={50} />,
            verb: chest ? 'Close' : 'Open',
            ready: true,
          }
        : focus === 'shop'
          ? {
              icon: 'pumpkin',
              node: <CoinIcon size={44} />,
              verb: shopOpen ? 'Close shop' : 'Trade',
              ready: true,
            }
          : focus === 'animal' && animal?.action
            ? {
                icon: animal.icon ?? 'wheat',
                node: animal.action === 'pet' ? <HeartIcon size={46} /> : undefined,
                verb: animal.verb,
                ready: true,
              }
            : focus === 'fish'
              ? fishAction && {
                  icon: 'fishingRod',
                  verb: fishAction.verb,
                  ready: true,
                  urgent: fishAction.urgent,
                }
              : focus === 'farm'
                ? farmAction && {
                    icon: farmAction.icon,
                    verb: farmAction.verb,
                    ready: farmAction.ready,
                  }
                : gatherTarget && {
                    icon: GATHER_ICON[gatherTarget.kind],
                    verb: gatherTarget.verb,
                    ready: gatherTarget.ready,
                    pips: { value: gatherTarget.hp, max: gatherTarget.maxHp },
                  };
  const nearFarm = f.nearFarm.value;
  const plot = f.plot.value;
  const water = f.water.value;
  const selectedSeed = f.selectedSeed.value;
  // `slots` changes whenever the bag does, so the counts stay current.
  const seeds = nearFarm && slots ? f.seedCounts() : null;
  const onFarm = f.onFarm.value;
  const hasCan = nearFarm && countItem(g.controller.inventory, 'wateringCan') > 0;
  const [panel, setPanel] = useState<'none' | 'settings' | 'inventory' | 'journal'>('none');
  const toggleJournal = () => setPanel((p) => (p === 'journal' ? 'none' : 'journal'));
  const [confirmReset, setConfirmReset] = useState(false);
  const open = panel === 'settings';
  const toggleInventory = () => setPanel((p) => (p === 'inventory' ? 'none' : 'inventory'));
  const [banner, setBanner] = useState(true);

  // Show the area name for a few seconds whenever it changes.
  useEffect(() => {
    setBanner(true);
    const t = setTimeout(() => setBanner(false), 3200);
    return () => clearTimeout(t);
  }, [zone]);

  const update = (patch: Partial<Settings>) => onSettingsChange({ ...settings, ...patch });

  return (
    <div class="hud safe-area">
      <div class={`zone-banner ${banner ? 'zone-banner--visible' : ''}`} aria-live="polite">
        <span class="zone-banner__leaf" aria-hidden="true" />
        {ZONE_NAMES[zone]}
      </div>

      {(fishStage === 'bite' || fishStage === 'reeling') && (
        <FishTapArea onTap={() => game.fishTap()} />
      )}

      <div class="hud__top-left">
        <ResourceStrip slots={slots} onOpen={toggleInventory} />
        <div class="hud__status">
          <ClockChip clock={clock} />
          <CoinChip coins={coins} />
        </div>
        {!building && !fish.active && <QuestTracker quest={quest} dailies={dailies} />}
      </div>

      <div class="hud__top-right">
        {hasHammer && !fish.active && (
          <button
            type="button"
            class={`hud-btn ${building ? 'hud-btn--on' : ''}`}
            aria-label={building ? 'Leave build mode' : 'Build'}
            aria-pressed={building}
            onClick={() => {
              setPanel('none');
              game.toggleBuild();
            }}
          >
            <ItemIcon item="hammer" size={28} />
          </button>
        )}
        <button type="button" class="hud-btn" aria-label="Fish journal" onClick={toggleJournal}>
          <span class="hud-btn__icon hud-btn__icon--book" aria-hidden="true" />
        </button>
        <button type="button" class="hud-btn" aria-label="Satchel" onClick={toggleInventory}>
          <span class="hud-btn__icon hud-btn__icon--bag" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="hud-btn"
          aria-label="Settings"
          onClick={() => setPanel(open ? 'none' : 'settings')}
        >
          <span class="hud-btn__icon hud-btn__icon--gear" aria-hidden="true" />
        </button>
      </div>

      {settings.showStats && (
        <div class="perf" aria-label="Performance">
          <span>{stats.fps} FPS</span>
          <span>{stats.frameMs} ms</span>
          <span>max {stats.worstMs} ms</span>
          <span>{stats.pixelRatio.toFixed(2)}x</span>
          <span>{stats.drawCalls} calls</span>
          <span>{Math.round(stats.triangles / 1000)}k tris</span>
          <span>{stats.quality}</span>
        </div>
      )}

      {!hasMoved && fishStage === 'idle' && !building && !shopOpen && panel === 'none' && (
        <div class="controls-hint">
          <span>
            <b>Left thumb</b> drag to walk
          </span>
          <span>
            <b>Right side</b> drag to look · pinch to zoom
          </span>
          <span>
            <b>Tap</b> the ground to walk there
          </span>
          <span>
            <b>Action button</b> chop · mine · pick up (or tap a tree or rock)
          </span>
          <span>
            <b>On the farm</b> till · plant · water · harvest (hold to work a whole row)
          </span>
          <span>
            <b>By the lake or a river spot</b> cast, tap when the bobber dips, tap in the green to
            reel in
          </span>
          <span>
            <b>Animals</b> tap a hen, cow or sheep to pet, feed, milk or shear · pick up eggs
          </span>
          <span>
            <b>Market stall</b> in the village: sell your goods, buy seeds and animals
          </span>
          <span>
            <b>Hammer button</b> build houses, coops, chests, fences, lamps and furniture
          </span>
        </div>
      )}

      {nearFarm && plot && focus === 'farm' && !building && <PlotChip plot={plot} />}
      {animal && focus !== 'farm' && !building && !fish.active && <AnimalChip target={animal} />}
      {seeds && !fish.active && !building && (
        <FarmToolbar
          showSeeds={onFarm}
          selected={selectedSeed}
          seeds={seeds}
          water={water}
          hasCan={hasCan}
          onSelect={(c) => f.selectSeed(c)}
          onWater={() => game.pressWater()}
        />
      )}
      {!building && !fish.active && (
        <Hotbar slots={slots} selected={selectedSlot} onSelect={(i) => game.hotbar.select(i)} />
      )}
      {!building && <ActionButton action={action} onHold={(h) => game.setActionHeld(h)} />}
      {building && <BuildBanner hud={build} />}
      {build.kind === 'browse' && (
        <BuildMenu building={b} slots={slots} onClose={() => game.toggleBuild()} />
      )}
      {build.kind === 'placing' && <PlacementBar hud={build} snap={snap} building={b} />}
      {build.kind === 'selected' && <SelectionBar hud={build} building={b} />}
      {chest && <ChestPanel view={chest} building={b} />}
      <Pickups pickups={g.pickups.value} notice={g.notice.value} />
      <FishingCues fishing={fish} />
      {card && <CatchCardView card={card} onClose={() => fish.dismissCard()} />}

      {panel === 'journal' && (
        <JournalPanel journal={fish.journal.value} onClose={() => setPanel('none')} />
      )}

      {panel === 'inventory' && (
        <InventoryPanel
          slots={slots}
          onMove={(a, b) => game.hotbar.move(a, b)}
          onClose={() => setPanel('none')}
        />
      )}
      {shopOpen && panel === 'none' && <ShopPanel shop={pr} coins={coins} />}
      {doneCard && <CompletionCardView card={doneCard} onClose={() => pr.dismissCard()} />}

      <div class={`sleep-fade ${sleeping ? 'sleep-fade--on' : ''}`} aria-hidden={!sleeping}>
        {sleeping && <span class="sleep-fade__text">Sleeping… zzz</span>}
      </div>

      {open && (
        <div class="settings-panel" role="dialog" aria-label="Settings" data-allow-scroll>
          <header>
            <strong>Settings</strong>
            <button type="button" class="btn btn--small" onClick={() => setPanel('none')}>
              Close
            </button>
          </header>
          <p class="settings-panel__label">Graphics quality</p>
          <div class="segmented" role="radiogroup" aria-label="Graphics quality">
            {QUALITY_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={settings.quality === o.value}
                class={`segmented__opt ${settings.quality === o.value ? 'segmented__opt--on' : ''}`}
                onClick={() => update({ quality: o.value })}
              >
                {o.label}
              </button>
            ))}
          </div>
          <label class="toggle">
            <input
              type="checkbox"
              checked={settings.showStats}
              onChange={(e) => update({ showStats: e.currentTarget.checked })}
            />
            Show performance stats
          </label>
          <label class="toggle">
            <input
              type="checkbox"
              checked={settings.sound}
              onChange={(e) => update({ sound: e.currentTarget.checked })}
            />
            Sound effects and nature sounds
          </label>
          <label class="slider">
            <span>Sound volume</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.soundVolume}
              disabled={!settings.sound}
              aria-label="Sound volume"
              onInput={(e) => update({ soundVolume: Number(e.currentTarget.value) })}
            />
          </label>
          <label class="toggle">
            <input
              type="checkbox"
              checked={settings.music}
              onChange={(e) => update({ music: e.currentTarget.checked })}
            />
            Music
          </label>
          <label class="slider">
            <span>Music volume</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.musicVolume}
              disabled={!settings.music}
              aria-label="Music volume"
              onInput={(e) => update({ musicVolume: Number(e.currentTarget.value) })}
            />
          </label>
          {confirmReset ? (
            <div class="confirm">
              <p>Start over? Your satchel and the valley will be reset.</p>
              <div class="confirm__row">
                <button type="button" class="btn btn--small" onClick={() => setConfirmReset(false)}>
                  Keep playing
                </button>
                <button type="button" class="btn btn--small btn--danger" onClick={onNewGame}>
                  Start over
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              class="btn btn--ghost settings-panel__exit"
              onClick={() => setConfirmReset(true)}
            >
              Start a new game
            </button>
          )}
          <button type="button" class="btn btn--ghost settings-panel__exit" onClick={onExit}>
            Back to title
          </button>
        </div>
      )}
    </div>
  );
}
