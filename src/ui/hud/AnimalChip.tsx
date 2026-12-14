import { MAX_FRIENDSHIP } from '../../data/animals';
import type { AnimalTargetInfo } from '../../game/features/AnimalsFeature';
import { ItemIcon } from '../components/ItemIcon';

const KIND_NAMES = { chicken: 'Hen', cow: 'Cow', sheep: 'Sheep', duck: 'Duck' } as const;

/** A heart (for the Pet action and friendship). `fill` 0, 0.5 or 1. */
export function HeartIcon({ size = 44, fill = 1 }: { size?: number; fill?: number }) {
  const id = `h${Math.round(fill * 2)}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" class="heart-icon">
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop offset={fill} stop-color="#e8576b" />
          <stop offset={fill} stop-color="rgb(255 240 225 / 0.25)" />
        </linearGradient>
      </defs>
      <path
        d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4 7.1 4c2 0 3.6 1.2 4.9 3 1.3-1.8 2.9-3 4.9-3 3.5 0 5.7 3.6 4.4 7.1-1.8 4.8-9.3 9.4-9.3 9.4z"
        fill={`url(#${id})`}
        stroke="#f08a9a"
        stroke-width="1.2"
      />
    </svg>
  );
}

/** Name, kind and friendship hearts of the animal in front of the player. */
export function AnimalChip({ target }: { target: AnimalTargetInfo }) {
  const hearts = [];
  for (let i = 0; i < MAX_FRIENDSHIP; i++) {
    const fill = Math.max(0, Math.min(1, target.hearts - i));
    hearts.push(<HeartIcon key={i} size={15} fill={fill} />);
  }
  const hint =
    target.action === 'collect'
      ? 'Ready to collect!'
      : target.action === 'pet'
        ? 'Say hello — pet once a day'
        : target.action === 'feed'
          ? 'Feed a wheat: faster produce'
          : 'Happy for today';
  return (
    <div
      class={`plot-chip animal-chip ${target.action === 'collect' ? 'plot-chip--ready' : ''}`}
      aria-live="polite"
    >
      {target.icon && <ItemIcon item={target.icon} size={26} />}
      <span>
        <b>
          {target.name} <small class="animal-chip__kind">{KIND_NAMES[target.kind]}</small>
        </b>
        <span class="animal-chip__hearts" aria-label={`${target.hearts} hearts`}>
          {hearts}
        </span>
        <small>{hint}</small>
      </span>
    </div>
  );
}
