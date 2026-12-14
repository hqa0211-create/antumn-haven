import { useState } from 'preact/hooks';
import { CROP_IDS, CROPS, WATERING_CAN_CAPACITY } from '../../data/crops';
import { type CropId, ITEMS } from '../../data/items';
import type { PlotInfo } from '../../game/features/FarmingFeature';
import { ItemIcon } from '../components/ItemIcon';

export interface FarmToolbarProps {
  /** Show the seed bag (on the farm); by the water only the can is shown. */
  readonly showSeeds: boolean;
  readonly selected: CropId;
  readonly seeds: Readonly<Record<CropId, number>>;
  readonly water: number;
  readonly hasCan: boolean;
  readonly onSelect: (crop: CropId) => void;
  readonly onWater: () => void;
}

/**
 * Farm buttons next to the action button (shown on and around the farm): the seed bag (tap to
 * pick which seed the action button plants) and the watering can (waters the plot ahead; its
 * gauge shows the water left).
 */
export function FarmToolbar({
  showSeeds,
  selected,
  seeds,
  water,
  hasCan,
  onSelect,
  onWater,
}: FarmToolbarProps) {
  const [picking, setPicking] = useState(false);
  return (
    <div class="farm-tools">
      {picking && showSeeds && (
        <div class="seed-picker" role="listbox" aria-label="Choose seeds">
          {CROP_IDS.map((id) => {
            const n = seeds[id];
            return (
              <button
                key={id}
                type="button"
                role="option"
                aria-selected={id === selected}
                aria-label={`${ITEMS[CROPS[id].seed].name}, ${n}`}
                class={`seed-picker__opt ${id === selected ? 'seed-picker__opt--on' : ''} ${n === 0 ? 'seed-picker__opt--empty' : ''}`}
                onClick={() => {
                  onSelect(id);
                  setPicking(false);
                }}
              >
                <ItemIcon item={CROPS[id].seed} size={34} />
                <span class="seed-picker__qty">{n}</span>
                <span class="seed-picker__name">{ITEMS[id].name}</span>
              </button>
            );
          })}
        </div>
      )}
      {showSeeds && (
        <button
          type="button"
          class={`farm-btn ${picking ? 'farm-btn--on' : ''}`}
          aria-label={`Seeds: ${ITEMS[CROPS[selected].seed].name}, ${seeds[selected]} left. Tap to change`}
          aria-expanded={picking}
          onClick={() => setPicking((p) => !p)}
        >
          <ItemIcon item={CROPS[selected].seed} size={34} />
          <span class={`farm-btn__badge ${seeds[selected] === 0 ? 'farm-btn__badge--empty' : ''}`}>
            {seeds[selected]}
          </span>
        </button>
      )}
      {hasCan && (
        <button
          type="button"
          class="farm-btn"
          aria-label={`Water (${water} of ${WATERING_CAN_CAPACITY} left)`}
          onPointerDown={(e) => {
            e.preventDefault();
            onWater();
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <ItemIcon item="wateringCan" size={34} />
          <span class="farm-btn__gauge" aria-hidden="true">
            <i style={{ height: `${(water / WATERING_CAN_CAPACITY) * 100}%` }} />
          </span>
        </button>
      )}
    </div>
  );
}

const STAGE_NAMES = ['Seedling', 'Sprouting', 'Growing', 'Ready'] as const;

const minutes = (s: number): string =>
  s >= 60 ? `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s` : `${s}s`;

/** A small card describing the plot ahead (crop, growth, watered). */
export function PlotChip({ plot }: { plot: PlotInfo }) {
  let title: string;
  let detail: string;
  switch (plot.status) {
    case 'untilled':
      title = 'Farmland';
      detail = 'Till it with the hoe';
      break;
    case 'tilled':
      title = 'Tilled soil';
      detail = plot.watered ? 'Watered · ready for seeds' : 'Ready for seeds';
      break;
    case 'growing':
      title = plot.crop ? ITEMS[plot.crop].name : '';
      detail = plot.watered
        ? `${STAGE_NAMES[plot.stage] ?? ''} · ${plot.percent}% · ${minutes(plot.secondsLeft)} to go`
        : `${plot.percent}% · Thirsty! Water to keep it growing`;
      break;
    case 'ready':
      title = plot.crop ? ITEMS[plot.crop].name : '';
      detail = 'Ready to harvest!';
      break;
  }
  return (
    <div
      class={`plot-chip ${plot.status === 'ready' ? 'plot-chip--ready' : ''} ${plot.status === 'growing' && !plot.watered ? 'plot-chip--dry' : ''}`}
      aria-live="polite"
    >
      {plot.crop && <ItemIcon item={plot.crop} size={26} />}
      <span>
        <b>{title}</b>
        <small>{detail}</small>
      </span>
      {plot.crop && plot.status === 'growing' && (
        <span class="plot-chip__bar" aria-hidden="true">
          <i style={{ width: `${plot.percent}%` }} />
        </span>
      )}
      {plot.status !== 'untilled' && (
        <span
          class={`plot-chip__drop ${plot.watered ? 'plot-chip__drop--on' : ''}`}
          aria-label={plot.watered ? 'Watered' : 'Dry'}
        />
      )}
    </div>
  );
}
