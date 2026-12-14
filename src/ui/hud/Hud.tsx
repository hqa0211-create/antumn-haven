import { useEffect, useState } from 'preact/hooks';
import type { Settings } from '../../app/settings';
import type { Game } from '../../game/Game';
import { QUALITY_LEVELS, QUALITY_PRESETS, type QualitySetting } from '../../render/quality';
import { ZONE_NAMES } from '../../world/zones';

export interface HudProps {
  readonly game: Game;
  readonly settings: Settings;
  readonly onSettingsChange: (s: Settings) => void;
  readonly onExit: () => void;
}

const QUALITY_OPTIONS: readonly { value: QualitySetting; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  ...QUALITY_LEVELS.map((l) => ({ value: l, label: QUALITY_PRESETS[l].label })),
];

/** In-game overlay: area name, controls hint, settings, performance stats. */
export function Hud({ game, settings, onSettingsChange, onExit }: HudProps) {
  const zone = game.zone.value;
  const stats = game.stats.value;
  const hasMoved = game.hasMoved.value;
  const [open, setOpen] = useState(false);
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

      <div class="hud__top-right">
        <button
          type="button"
          class="hud-btn"
          aria-label="Settings"
          onClick={() => setOpen((v) => !v)}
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
        </div>
      )}

      {open && (
        <div class="settings-panel" role="dialog" aria-label="Settings" data-allow-scroll>
          <header>
            <strong>Settings</strong>
            <button type="button" class="btn btn--small" onClick={() => setOpen(false)}>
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
          <button type="button" class="btn btn--ghost settings-panel__exit" onClick={onExit}>
            Back to title
          </button>
        </div>
      )}
    </div>
  );
}
