import type { BuildableId } from '../../data/buildings';

/**
 * Build menu icons: small inline SVGs in the same flat low-poly style as the item icons.
 * Placeholder art; swap for painted icons later without touching callers.
 */
export function BuildIcon({ type, size = 48 }: { type: BuildableId; size?: number }) {
  return (
    <svg
      class="item-icon"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[type]}
    </svg>
  );
}

const ICONS: Record<BuildableId, preact.JSX.Element> = {
  woodenHouse: (
    <g>
      <rect x="21" y="5" width="3.6" height="8" fill="#8a7f73" />
      <rect x="20.4" y="4" width="4.8" height="1.8" fill="#6e655b" />
      <rect x="5.5" y="15" width="21" height="13" fill="#c08a50" />
      <path d="M5.5 18 H26.5 M5.5 21.5 H26.5 M5.5 25 H26.5" stroke="#a87442" stroke-width="1.4" />
      <path d="M2.5 16.5 L16 6.5 L29.5 16.5 Z" fill="#6f7d3c" />
      <path d="M2.5 16.5 L16 6.5 L16 9 L5.5 17 Z" fill="#56622e" />
      <rect x="13.5" y="20" width="5" height="8" rx="0.8" fill="#7a3b2a" />
      <rect
        x="7.5"
        y="19"
        width="4.2"
        height="3.8"
        fill="#f7c66d"
        stroke="#5e3b22"
        stroke-width="0.9"
      />
      <rect
        x="20.3"
        y="19"
        width="4.2"
        height="3.8"
        fill="#f7c66d"
        stroke="#5e3b22"
        stroke-width="0.9"
      />
      <rect x="4.5" y="27.6" width="23" height="2" fill="#8b8175" />
    </g>
  ),
  chickenCoop: (
    <g>
      <path d="M8 22 V28 M24 22 V28" stroke="#5e3d25" stroke-width="1.8" />
      <rect x="6" y="12" width="20" height="10.5" fill="#b5482f" />
      <path
        d="M10 12 V22.5 M14 12 V22.5 M18 12 V22.5 M22 12 V22.5"
        stroke="#963a26"
        stroke-width="1.2"
      />
      <path d="M4 13.5 L27.5 8 L28 10.2 L4.5 15.5 Z" fill="#6b4a32" />
      <rect
        x="8.5"
        y="15.5"
        width="5"
        height="7"
        fill="#3b2a1e"
        stroke="#f1e4c8"
        stroke-width="1"
      />
      <circle cx="20" cy="16.5" r="2" fill="#f7c66d" stroke="#f1e4c8" stroke-width="0.9" />
      <path d="M9 22.5 L4 29" stroke="#9a6a3c" stroke-width="2.4" />
      <ellipse cx="25.5" cy="26.5" rx="3" ry="2.4" fill="#f6f1e6" />
      <circle cx="27.6" cy="24.3" r="1.5" fill="#f6f1e6" />
      <path d="M27.6 22.6 l0.6 -1 l0.6 1" fill="#d9372a" />
      <path d="M29 24.4 l1.2 0.4 l-1.2 0.4 z" fill="#f2b43a" />
    </g>
  ),
  storageChest: (
    <g>
      <rect x="4" y="15" width="24" height="12" rx="1" fill="#a8743f" />
      <path d="M4 19 H28 M4 23 H28" stroke="#93633a" stroke-width="1.2" />
      <path d="M4 15 Q16 4 28 15 Z" fill="#b58149" />
      <rect x="8" y="9.5" width="2.6" height="17.5" fill="#4a4440" />
      <rect x="21.4" y="9.5" width="2.6" height="17.5" fill="#4a4440" />
      <rect x="13.6" y="14" width="4.8" height="5.4" rx="1" fill="#d9b44a" />
      <circle cx="16" cy="16.6" r="0.9" fill="#4a4440" />
    </g>
  ),
  fence: (
    <g>
      <rect x="4" y="8" width="3.4" height="19" fill="#5e3d25" />
      <rect x="24.6" y="8" width="3.4" height="19" fill="#5e3d25" />
      <rect x="2" y="12" width="28" height="3" fill="#b58149" />
      <rect x="2" y="19" width="28" height="3" fill="#a8743f" />
      <rect x="14.6" y="10" width="2.6" height="17" fill="#93633a" />
      <path d="M2 28 H30" stroke="#7a9a42" stroke-width="2" stroke-linecap="round" />
    </g>
  ),
  fenceGate: (
    <g>
      <rect x="3" y="6" width="3.6" height="22" fill="#5e3d25" />
      <rect x="25.4" y="6" width="3.6" height="22" fill="#5e3d25" />
      <path d="M2.6 6 L4.8 3.5 L7 6 Z M25 6 L27.2 3.5 L29.4 6 Z" fill="#5e3d25" />
      <rect x="7" y="11" width="18" height="2.6" fill="#b58149" />
      <rect x="7" y="21" width="18" height="2.6" fill="#b58149" />
      <path d="M8 22.5 L24 12.5" stroke="#93633a" stroke-width="2.2" />
      <path d="M10 11 V24 M16 11 V24 M22 11 V24" stroke="#a8743f" stroke-width="1.6" />
      <path d="M2 28.5 H30" stroke="#7a9a42" stroke-width="2" stroke-linecap="round" />
    </g>
  ),
  lampPost: (
    <g>
      <circle cx="21" cy="15" r="7" fill="#ffd27a" opacity="0.28" />
      <rect x="10" y="5" width="2.6" height="23" fill="#3b2a1e" />
      <rect x="10" y="5" width="12" height="1.8" fill="#3b2a1e" />
      <path d="M17.5 9 L21 6.8 L24.5 9 Z" fill="#2e2219" />
      <rect
        x="18.3"
        y="9"
        width="5.4"
        height="7"
        fill="#ffcf73"
        stroke="#2e2219"
        stroke-width="1"
      />
      <rect x="18" y="16" width="6" height="1.4" fill="#2e2219" />
      <ellipse cx="11.3" cy="28.5" rx="4" ry="1.5" fill="#8b8175" />
    </g>
  ),
  pumpkinLantern: (
    <g>
      <circle cx="16" cy="18" r="13" fill="#ffd27a" opacity="0.18" />
      <ellipse cx="16" cy="19" rx="12" ry="9.5" fill="#e0701f" />
      <ellipse cx="16" cy="19" rx="6.5" ry="9.5" fill="#ef8a2e" />
      <path d="M15 10 q0 -4 3 -5 l1 1.6 q-2.4 1 -2.4 3.4 z" fill="#5e7a2e" />
      <path d="M9 16 l2.4 -3.4 l2.4 3.4 z M18.2 16 l2.4 -3.4 l2.4 3.4 z" fill="#ffd56a" />
      <path
        d="M8.5 21 q7.5 6 15 0 l-2.5 1 l-1.5 -1 l-2 1.4 l-2 -1.4 l-2 1.4 l-1.5 -1 z"
        fill="#ffd56a"
      />
    </g>
  ),
  bench: (
    <g>
      <rect x="4" y="9" width="24" height="3" rx="0.6" fill="#b58149" />
      <rect x="4" y="13" width="24" height="3" rx="0.6" fill="#a8743f" />
      <rect x="3" y="18" width="26" height="3.2" rx="0.6" fill="#93633a" />
      <path d="M6 9 V28 M26 9 V28" stroke="#5e3d25" stroke-width="2.4" />
      <path d="M9 21 V28 M23 21 V28" stroke="#5e3d25" stroke-width="2" />
    </g>
  ),
  picnicTable: (
    <g>
      <rect x="3" y="10" width="26" height="3.6" rx="0.6" fill="#b58149" />
      <path
        d="M8 13.6 L5 28 M24 13.6 L27 28 M8 13.6 L11 28 M24 13.6 L21 28"
        stroke="#5e3d25"
        stroke-width="1.8"
      />
      <rect x="1.5" y="19.5" width="11" height="2.6" rx="0.6" fill="#a8743f" />
      <rect x="19.5" y="19.5" width="11" height="2.6" rx="0.6" fill="#a8743f" />
      <ellipse cx="20" cy="8.6" rx="3" ry="2.2" fill="#e9792a" />
      <rect x="11" y="6" width="2.4" height="4" fill="#f1e4c8" />
    </g>
  ),
  chair: (
    <g>
      <rect x="9" y="4" width="2.4" height="24" fill="#5e3d25" />
      <rect x="21" y="16" width="2.4" height="12" fill="#5e3d25" />
      <path d="M11 6.5 H20 M11 10 H20 M11 13.5 H20" stroke="#a8743f" stroke-width="2.2" />
      <rect x="8" y="16" width="16" height="3" rx="0.6" fill="#a8743f" />
      <rect x="9" y="14" width="14" height="2.6" rx="1.2" fill="#b8503a" />
      <rect x="12" y="19" width="2" height="9" fill="#5e3d25" />
    </g>
  ),
  planter: (
    <g>
      <path
        d="M8 18 V12 M12 18 V10 M16 18 V11.5 M20 18 V9.5 M24 18 V12"
        stroke="#4f7a32"
        stroke-width="1.2"
      />
      <circle cx="8" cy="11" r="2.4" fill="#e0562f" />
      <circle cx="12" cy="9" r="2.4" fill="#f2b43a" />
      <circle cx="16" cy="10.5" r="2.4" fill="#c2405c" />
      <circle cx="20" cy="8.5" r="2.4" fill="#f08a3c" />
      <circle cx="24" cy="11" r="2.4" fill="#e9d35a" />
      <rect x="4" y="17" width="24" height="5.5" fill="#a8743f" />
      <rect x="4" y="22.5" width="24" height="5.5" fill="#93633a" />
      <rect x="3" y="16" width="3" height="13" fill="#5e3d25" />
      <rect x="26" y="16" width="3" height="13" fill="#5e3d25" />
    </g>
  ),
};
