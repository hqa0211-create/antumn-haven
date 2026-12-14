import { FISH, FISH_IDS, type FishId } from '../../data/fish';
import type { CropId, ItemId } from '../../data/items';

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

const CROP_ICONS: Record<CropId, preact.JSX.Element> = {
  carrot: (
    <g>
      <path d="M8 26 L19 11 Q23 9 24 13 Z" fill="#ee7a25" />
      <path d="M11 22 l3 1 M14 18 l3 1.2 M17 14.5 l2.5 1" stroke="#c45a17" stroke-width="1" />
      <path d="M21 12 q-1 -7 2 -9 q1 5 -1 9 z" fill="#5f9a3a" />
      <path d="M22 12 q4 -6 8 -6 q-2 5 -7 7 z" fill="#78b347" />
      <path d="M21 12 q-6 -4 -6 -8 q5 1 7 7 z" fill="#4f8a32" />
    </g>
  ),
  potato: (
    <g>
      <path d="M5 18 Q5 9 15 9 Q27 8 28 16 Q28 25 17 25 Q5 26 5 18 Z" fill="#c49a5e" />
      <path d="M8 13 Q12 10 18 10" stroke="#ddb878" stroke-width="2" fill="none" />
      <circle cx="11" cy="18" r="1" fill="#8a6537" />
      <circle cx="19" cy="15" r="1" fill="#8a6537" />
      <circle cx="22" cy="20" r="1" fill="#8a6537" />
      <circle cx="15" cy="21" r="0.8" fill="#8a6537" />
    </g>
  ),
  pumpkin: (
    <g>
      <ellipse cx="16" cy="19" rx="13" ry="9.5" fill="#e0701f" />
      <ellipse cx="16" cy="19" rx="7.5" ry="9.5" fill="#ef8a2e" />
      <ellipse cx="16" cy="19" rx="2.6" ry="9.5" fill="#f59a3c" />
      <path d="M15 10 q0 -5 4 -6 l1 2 q-3 1 -3 4 z" fill="#5e7a2e" />
      <path d="M18 9 q5 -3 8 0 q-4 2 -8 0 z" fill="#78a347" />
    </g>
  ),
  wheat: (
    <g fill="#e3b552">
      <path d="M16 30 L16 8" stroke="#b98c38" stroke-width="1.6" />
      <path d="M11 30 L13 12" stroke="#b98c38" stroke-width="1.4" />
      <path d="M21 30 L19 12" stroke="#b98c38" stroke-width="1.4" />
      <ellipse cx="16" cy="6" rx="2.2" ry="4.4" />
      <ellipse cx="13" cy="11" rx="2" ry="4" transform="rotate(-10 13 11)" />
      <ellipse cx="19" cy="11" rx="2" ry="4" transform="rotate(10 19 11)" />
      <ellipse cx="16" cy="14" rx="1.8" ry="3" fill="#f0c866" />
      <path d="M8 21 Q16 17 24 21" stroke="#a3452c" stroke-width="2" fill="none" />
    </g>
  ),
  strawberry: (
    <g>
      <path d="M6 12 Q16 6 26 12 Q26 22 16 29 Q6 22 6 12 Z" fill="#d8283c" />
      <path d="M9 13 Q14 10 18 11" stroke="#f0606a" stroke-width="2" fill="none" />
      <path d="M8 10 l4 -5 l4 4 l4 -4 l4 5 q-8 3 -16 0 z" fill="#5f9a3a" />
      <g fill="#f8e28a">
        <circle cx="12" cy="16" r="0.9" />
        <circle cx="17" cy="15" r="0.9" />
        <circle cx="21" cy="17" r="0.9" />
        <circle cx="14" cy="21" r="0.9" />
        <circle cx="19" cy="21.5" r="0.9" />
        <circle cx="16.5" cy="25" r="0.9" />
      </g>
    </g>
  ),
  corn: (
    <g>
      <path d="M16 3 Q23 8 22 19 Q21 26 16 28 Q11 26 10 19 Q9 8 16 3 Z" fill="#f2c53d" />
      <path
        d="M12 10 H20 M11 14 H21 M11 18 H21 M11.5 22 H20.5 M16 4 V27"
        stroke="#d9a42a"
        stroke-width="0.9"
      />
      <path d="M16 29 Q6 24 7 10 Q12 18 16 22 Z" fill="#79a845" />
      <path d="M16 29 Q26 24 25 10 Q20 18 16 22 Z" fill="#5f8f37" />
    </g>
  ),
};

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** A fish drawn from its species' colours and markings (head to the right). */
export function fishIcon(id: FishId, silhouette = false): preact.JSX.Element {
  const l = FISH[id].look;
  const ry = Math.max(3.4, l.depth * 13);
  const body = silhouette ? '#6e523c' : hex(l.body);
  const fin = silhouette ? '#6e523c' : hex(l.fin);
  const clip = `fish-${id}${silhouette ? '-s' : ''}`;
  const marks: preact.JSX.Element[] = [];
  if (!silhouette) {
    const a = hex(l.accent);
    if (l.pattern === 'bars')
      for (const x of [9, 13, 17])
        marks.push(<rect key={x} x={x} y="8" width="2" height="9" fill={a} />);
    if (l.pattern === 'spots')
      for (const [x, y] of [
        [8, 13],
        [12, 11],
        [15, 14],
        [18, 12],
        [11, 15],
      ])
        marks.push(<circle key={`${x}${y}`} cx={x} cy={y} r="1.1" fill={a} />);
    if (l.pattern === 'stripe')
      marks.push(<rect key="s" x="4" y="14.6" width="22" height="2" fill={a} />);
    if (l.pattern === 'shine')
      marks.push(
        <path key="sh" d="M8 11 q4 -2 8 0" stroke={a} stroke-width="1.6" fill="none" />,
        <path key="sh2" d="M7 18 q5 2 9 0" stroke="#fff6d0" stroke-width="1" fill="none" />,
      );
  }
  return (
    <g>
      <defs>
        <clipPath id={clip}>
          <ellipse cx="16" cy="16" rx="11" ry={ry} />
        </clipPath>
      </defs>
      <path d={`M6 16 L1 ${16 - ry * 0.9} Q3 16 1 ${16 + ry * 0.9} Z`} fill={fin} />
      <path d={`M12 ${16 - ry + 0.5} Q16 ${16 - ry - 4} 20 ${16 - ry + 1} Z`} fill={fin} />
      <ellipse cx="16" cy="16" rx="11" ry={ry} fill={body} />
      <g clip-path={`url(#${clip})`}>
        {!silhouette && <rect x="4" y={16 + ry * 0.2} width="24" height={ry} fill={hex(l.belly)} />}
        {marks}
      </g>
      {!silhouette && (
        <>
          <circle cx="22.5" cy={16 - ry * 0.25} r="1.5" fill="#1d1a18" />
          <circle cx="23" cy={16 - ry * 0.35} r="0.5" fill="#fff" />
          <path
            d={`M24.5 ${16 + ry * 0.15} q1.5 0.5 2.4 0`}
            stroke="#5a2e22"
            stroke-width="0.8"
            fill="none"
          />
        </>
      )}
      {silhouette && (
        <text x="16" y="19.5" text-anchor="middle" font-size="9" font-weight="800" fill="#f3d9b4">
          ?
        </text>
      )}
    </g>
  );
}

const FISH_ICONS = Object.fromEntries(FISH_IDS.map((id) => [id, fishIcon(id)])) as Record<
  FishId,
  preact.JSX.Element
>;

/** A seed packet showing its crop. */
const seedPacket = (crop: CropId, color: string) => (
  <g>
    <path d="M6 5 H26 V28 Q16 30 6 28 Z" fill="#f2e3c2" />
    <path d="M6 5 H26 V9 H6 Z" fill={color} />
    <path
      d="M6 9 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5"
      fill="none"
      stroke="#f2e3c2"
      stroke-width="0.8"
    />
    <g transform="translate(8.5 10.5) scale(0.48)">{CROP_ICONS[crop]}</g>
    <circle cx="10" cy="26" r="0.9" fill="#a17a46" />
    <circle cx="13" cy="25.4" r="0.9" fill="#a17a46" />
    <circle cx="16" cy="26.2" r="0.9" fill="#a17a46" />
  </g>
);

const ICONS: Record<ItemId, preact.JSX.Element> = {
  ...CROP_ICONS,
  ...FISH_ICONS,
  egg: (
    <g>
      <ellipse cx="16" cy="27.5" rx="8" ry="1.8" fill="#000" opacity="0.18" />
      <path
        d="M16 4 C9 4 6.5 15 6.5 19 C6.5 24.5 10.6 28 16 28 C21.4 28 25.5 24.5 25.5 19 C25.5 15 23 4 16 4 Z"
        fill="#d9a46c"
      />
      <path
        d="M12 9 C10.5 11 9.6 14 9.4 16.5"
        stroke="#f3d1a6"
        stroke-width="2.2"
        stroke-linecap="round"
        fill="none"
      />
      <circle cx="19" cy="21" r="0.9" fill="#b98250" />
      <circle cx="21.5" cy="17" r="0.7" fill="#b98250" />
    </g>
  ),
  duckEgg: (
    <g>
      <ellipse cx="16" cy="27.5" rx="8.5" ry="1.8" fill="#000" opacity="0.18" />
      <path
        d="M16 3.5 C8.6 3.5 6 15 6 19 C6 24.8 10.4 28.3 16 28.3 C21.6 28.3 26 24.8 26 19 C26 15 23.4 3.5 16 3.5 Z"
        fill="#cfe4e0"
      />
      <path
        d="M11.6 9 C10 11 9.1 14 8.9 16.6"
        stroke="#f2fbf9"
        stroke-width="2.2"
        stroke-linecap="round"
        fill="none"
      />
      <circle cx="20" cy="20" r="0.8" fill="#a9c6c1" />
    </g>
  ),
  milk: (
    <g>
      <path
        d="M12 3 H20 V6 L23 10.5 V27 Q23 29 21 29 H11 Q9 29 9 27 V10.5 L12 6 Z"
        fill="#f5f1e8"
      />
      <path d="M12 3 H20 V5.4 H12 Z" fill="#4e7fc2" />
      <path d="M9 15 H23 V22 H9 Z" fill="#4e7fc2" />
      <path
        d="M13 17.2 h6 M13 19.6 h4"
        stroke="#f5f1e8"
        stroke-width="1.2"
        stroke-linecap="round"
      />
      <path
        d="M11 11 V26"
        stroke="#ffffff"
        stroke-width="1.6"
        stroke-linecap="round"
        opacity="0.8"
      />
    </g>
  ),
  wool: (
    <g>
      <circle cx="16" cy="17" r="11" fill="#f1e6d2" />
      <path
        d="M7 13 C12 10 20 10 25 14 M6 18 C12 15 21 15 26.5 19 M8 23 C13 20.5 20 20.5 24.5 24"
        stroke="#d8c6a6"
        stroke-width="1.6"
        fill="none"
        stroke-linecap="round"
      />
      <path
        d="M22 26 Q27 28 28 30"
        stroke="#d8c6a6"
        stroke-width="1.6"
        fill="none"
        stroke-linecap="round"
      />
    </g>
  ),
  fishingRod: (
    <g>
      <path d="M5 29 L27 4" stroke="#6b4a2e" stroke-width="2" stroke-linecap="round" />
      <path d="M5 29 L9 24.5" stroke="#c9a06a" stroke-width="3.4" stroke-linecap="round" />
      <circle cx="11" cy="24" r="2.6" fill="#5b5f66" />
      <path d="M27 4 Q29 14 26 22" stroke="#f6f0e2" stroke-width="0.8" fill="none" />
      <circle cx="26" cy="23.5" r="2" fill="#d9372a" />
      <rect x="24" y="23.4" width="4" height="2" rx="1" fill="#f6f1e6" />
    </g>
  ),
  hammer: (
    <g>
      <path d="M9 28 L19.5 11" stroke="#a87444" stroke-width="3.2" stroke-linecap="round" />
      <path d="M9 28 L12 23" stroke="#7a5232" stroke-width="3.6" stroke-linecap="round" />
      <path d="M13 6 L25 13.5 L22 18.5 L10 11 Z" fill="#7d838c" />
      <path d="M13 6 L25 13.5 L24 15 L12 7.6 Z" fill="#a9b0b8" />
      <rect
        x="23"
        y="12"
        width="4.6"
        height="6.6"
        rx="1"
        fill="#5b6068"
        transform="rotate(32 25 15)"
      />
    </g>
  ),
  carrotSeeds: seedPacket('carrot', '#ee7a25'),
  potatoSeeds: seedPacket('potato', '#a77b45'),
  pumpkinSeeds: seedPacket('pumpkin', '#d9611c'),
  wheatSeeds: seedPacket('wheat', '#c9962e'),
  strawberrySeeds: seedPacket('strawberry', '#c4243a'),
  cornSeeds: seedPacket('corn', '#5f8f37'),
  hoe: (
    <g>
      <path d="M7 29 L23 5" stroke="#9a6a3e" stroke-width="3" stroke-linecap="round" />
      <path d="M20 4 L29 7 L27 12 L19 8 Z" fill="#9aa0a8" />
      <path d="M27 12 L29 7 L30 8 L28.5 12.5 Z" fill="#eef1f4" />
    </g>
  ),
  wateringCan: (
    <g>
      <path d="M6 13 H20 V26 Q13 28 6 26 Z" fill="#5f8fa8" />
      <path d="M6 13 H20 V16 H6 Z" fill="#7aaec6" />
      <path d="M20 22 L28 11 L30 12 L22 25 Z" fill="#5f8fa8" />
      <path d="M26.5 9.5 L31 12.5 L29 15 L25 12 Z" fill="#46738c" />
      <path d="M8 13 Q13 4 18 13" stroke="#46738c" stroke-width="2.2" fill="none" />
      <path d="M4 17 Q2 20 6 22" stroke="#46738c" stroke-width="2.2" fill="none" />
    </g>
  ),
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
