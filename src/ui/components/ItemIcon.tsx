import type { ItemId } from '../../data/items';

/**
 * Item icons as small inline SVGs (consistent on every device, unlike emoji). Placeholder art
 * matching the low-poly look; swap for painted icons later without touching callers.
 */
export function ItemIcon({ item, size = 32 }: { item: ItemId; size?: number }) {
  return (
    <svg
      class="item-icon"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[item]}
    </svg>
  );
}

const ICONS: Record<ItemId, preact.JSX.Element> = {
  wood: (
    <g>
      <rect
        x="3"
        y="12"
        width="22"
        height="10"
        rx="3"
        fill="#8a5a34"
        transform="rotate(-14 14 17)"
      />
      <rect
        x="3"
        y="12"
        width="22"
        height="3"
        rx="1.5"
        fill="#a8703f"
        transform="rotate(-14 14 17)"
      />
      <ellipse cx="25" cy="14" rx="4.2" ry="5.2" fill="#e6c08a" transform="rotate(-14 25 14)" />
      <ellipse
        cx="25"
        cy="14"
        rx="2.2"
        ry="2.9"
        fill="none"
        stroke="#c99a62"
        stroke-width="1"
        transform="rotate(-14 25 14)"
      />
    </g>
  ),
  stone: (
    <g>
      <path d="M5 22 L9 11 L18 7 L26 12 L28 21 L20 26 L10 26 Z" fill="#8d857a" />
      <path d="M9 11 L18 7 L26 12 L17 15 Z" fill="#b3a796" />
      <path d="M17 15 L26 12 L28 21 L20 26 Z" fill="#6f675e" />
    </g>
  ),
  branch: (
    <g stroke-linecap="round">
      <path d="M4 25 L28 8" stroke="#6b4630" stroke-width="3" />
      <path d="M14 18 L13 9" stroke="#6b4630" stroke-width="2" />
      <path d="M20 14 L27 17" stroke="#6b4630" stroke-width="2" />
      <path d="M12 9 q-5 -3 -4 -7 q5 1 4 7 z" fill="#e0612b" stroke="none" />
      <path d="M27 17 q5 -1 4 3 q-4 1 -4 -3 z" fill="#f4c34a" stroke="none" />
    </g>
  ),
  berries: (
    <g>
      <path d="M16 4 q6 0 9 5 q-6 1 -9 -5 z" fill="#5f8a3a" />
      <path d="M16 5 L13 13 M16 5 L20 14" stroke="#5a3b28" stroke-width="1.3" fill="none" />
      <circle cx="11" cy="18" r="5" fill="#c4243a" />
      <circle cx="20" cy="19" r="5" fill="#6a2a72" />
      <circle cx="15" cy="25" r="5" fill="#d8344a" />
      <circle cx="9.5" cy="16.5" r="1.4" fill="#fff" opacity="0.6" />
      <circle cx="18.5" cy="17.5" r="1.4" fill="#fff" opacity="0.5" />
      <circle cx="13.5" cy="23.5" r="1.4" fill="#fff" opacity="0.6" />
    </g>
  ),
  axe: (
    <g>
      <path d="M8 28 L22 6" stroke="#9a6a3e" stroke-width="3.2" stroke-linecap="round" />
      <path d="M17 5 L27 4 Q29 11 24 15 L18 12 Z" fill="#a9afb8" />
      <path d="M27 4 Q29 11 24 15 L25.5 13 Q27.5 9 26 4.5 Z" fill="#eef1f4" />
    </g>
  ),
  pickaxe: (
    <g>
      <path d="M9 28 L21 8" stroke="#9a6a3e" stroke-width="3.2" stroke-linecap="round" />
      <path d="M5 10 Q15 1 29 7 Q17 6 8 13 Z" fill="#9aa0a8" />
      <path d="M18 6 L23 9 L21 11 L16 8 Z" fill="#5b5f66" />
    </g>
  ),
};
