import type { NodeKind } from '../../data/gathering';
import type { ItemId } from '../../data/items';
import type { TargetInfo } from '../../game/features/GatheringFeature';
import { ItemIcon } from '../components/ItemIcon';

const ICON: Record<NodeKind, ItemId> = {
  tree: 'axe',
  rock: 'pickaxe',
  branch: 'branch',
  berryBush: 'berries',
};

export interface ActionButtonProps {
  readonly target: TargetInfo | null;
  readonly onHold: (held: boolean) => void;
}

/**
 * The big contextual button for the right thumb: shows what it will do (Chop, Mine, Pick up,
 * Pick berries) for whatever is in front of the player. Tap for one action, hold to keep going.
 */
export function ActionButton({ target, onHold }: ActionButtonProps) {
  const release = () => onHold(false);
  const showHp = target && target.maxHp > 1;
  return (
    <div class="action">
      <button
        type="button"
        class={`action-btn ${target ? 'action-btn--live' : ''} ${target && !target.ready ? 'action-btn--blocked' : ''}`}
        aria-label={target ? target.verb : 'Action'}
        onPointerDown={(e) => {
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
          onHold(true);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onContextMenu={(e) => e.preventDefault()}
      >
        {target ? (
          <ItemIcon item={ICON[target.kind]} size={46} />
        ) : (
          <span class="action-btn__idle" />
        )}
      </button>
      <span class="action__label">{target ? target.verb : ''}</span>
      {showHp && (
        <span class="action__hp" aria-label={`${target.hp} of ${target.maxHp} left`}>
          {Array.from({ length: target.maxHp }, (_, i) => (
            <i key={i} class={i < target.hp ? 'on' : ''} />
          ))}
        </span>
      )}
    </div>
  );
}
