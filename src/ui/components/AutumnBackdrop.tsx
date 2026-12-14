/**
 * Golden-hour valley silhouette drawn as one inline SVG (no image downloads).
 * Purely decorative placeholder art for the landing screen.
 */
export function AutumnBackdrop() {
  return (
    <div class="backdrop" aria-hidden="true">
      <div class="backdrop__sun" />
      <svg class="backdrop__hills" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
        <path
          fill="#a8462a"
          opacity="0.55"
          d="M0 560 C 200 500 360 520 520 545 C 700 575 840 470 1040 490 C 1240 510 1400 470 1600 500 L1600 900 L0 900 Z"
        />
        <g fill="#7d2f1f" opacity="0.8">
          {FAR_TREES.map(([x, y, s], i) => (
            <path key={i} d={`M${x} ${y} l${-14 * s} ${46 * s} h${28 * s} Z`} />
          ))}
        </g>
        <path
          fill="#6a2a1c"
          d="M0 650 C 180 600 380 640 560 620 C 760 598 900 660 1100 640 C 1300 620 1450 600 1600 625 L1600 900 L0 900 Z"
        />
        <path
          fill="#3f1b12"
          d="M0 760 C 220 720 420 770 640 745 C 860 720 1040 780 1260 755 C 1420 738 1520 742 1600 750 L1600 900 L0 900 Z"
        />
        <path fill="#2b1810" d="M0 840 C 400 815 900 860 1600 830 L1600 900 L0 900 Z" />
      </svg>
      <div class="backdrop__vignette" />
    </div>
  );
}

/** [x, baseY, scale] of small conifer silhouettes along the far ridge. */
const FAR_TREES: ReadonlyArray<readonly [number, number, number]> = [
  [90, 505, 1],
  [130, 500, 1.3],
  [170, 507, 0.9],
  [610, 512, 1.1],
  [650, 505, 1.4],
  [690, 500, 1],
  [980, 455, 1.2],
  [1020, 450, 1.5],
  [1062, 458, 1],
  [1100, 462, 1.2],
  [1380, 455, 1.1],
  [1420, 450, 1.4],
  [1460, 456, 1],
];
