import type { ComponentChildren } from 'preact';
import type { ItemId } from '../../data/items';
import { ItemIcon } from '../components/ItemIcon';

/** What the action button shows: an icon, a verb and (optionally) hit points left. */
export interface ActionView {
  readonly icon: ItemId;
  /** Drawn instead of the item icon (e.g. a storage chest). */
  readonly node?: ComponentChildren;
  readonly verb: string;
  /** False if it can't happen right now (missing tool or seeds, empty can, full bag). */
  readonly ready: boolean;
  readonly pips?: { readonly value: number; readonly max: number } | null;
  /** Needs a tap right now (a fish is biting): the button flashes. */
  readonly urgent?: boolean;
}

export interface ActionButtonProps {
  readonly action: ActionView | null;
  readonly onHold: (held: boolean) => void;
}

/**
 * The big contextual button for the right thumb: shows what it will do (Chop, Mine, Till, Plant,
 * Water, Harvest…) for whatever is in front of the player. Tap for one action, hold to keep going.
 */
export function ActionButton({ action, onHold }: ActionButtonProps) {
  const release = () => onHold(false);
  const pips = action?.pips && action.pips.max > 1 ? action.pips : null;
  return (
    <div class="action">
      <button
        type="button"
        class={`action-btn ${action ? 'action-btn--live' : ''} ${action && !action.ready ? 'action-btn--blocked' : ''} ${action?.urgent ? 'action-btn--urgent' : ''}`}
        aria-label={action ? action.verb : 'Action'}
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
        {action ? (
          (action.node ?? <ItemIcon item={action.icon} size={46} />)
        ) : (
          <span class="action-btn__idle" />
        )}
      </button>
      <span class="action__label">{action ? action.verb : ''}</span>
      {pips && (
        <span class="action__hp" aria-label={`${pips.value} of ${pips.max} left`}>
          {Array.from({ length: pips.max }, (_, i) => (
            <i key={i} class={i < pips.value ? 'on' : ''} />
          ))}
        </span>
      )}
    </div>
  );
}
