import { useEffect, useState } from 'preact/hooks';
import type { Settings } from '../../app/settings';
import type { Game } from '../../game/Game';
import { QUALITY_LEVELS, QUALITY_PRESETS, type QualitySetting } from '../../render/quality';
import { ZONE_NAMES } from '../../world/zones';
import { ActionButton } from './ActionButton';
import { InventoryPanel } from './InventoryPanel';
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

/** In-game overlay: area name, controls hint, settings, performance stats. */
export function Hud({ game, settings, onSettingsChange, onExit, onNewGame }: HudProps) {
  const zone = game.zone.value;
  const stats = game.stats.value;
  const hasMoved = game.hasMoved.value;
  const g = game.gathering;
  const slots = g.inventorySlots.value;
  const [panel, setPanel] = useState<'none' | 'settings' | 'inventory'>('none');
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

      <ResourceStrip slots={slots} onOpen={toggleInventory} />

      <div class="hud__top-right">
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
          <span>{stats.pixelRatio.toFixed(2)}x</span>
          <span>{stats.drawCalls} calls</span>
          <span>{Math.round(stats.triangles / 1000)}k tris</span>
          <span>{stats.quality}</span>
        </div>
      )}

      {!hasMoved && (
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
        </div>
      )}

      <ActionButton target={g.target.value} onHold={(h) => game.setActionHeld(h)} />
      <Pickups pickups={g.pickups.value} notice={g.notice.value} />

      {panel === 'inventory' && <InventoryPanel slots={slots} onClose={() => setPanel('none')} />}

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
            Sound effects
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
