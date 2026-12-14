import type { ClockView } from '../../game/features/DayNightFeature';

/** A small sun or moon that rises and sets on a dial, for the clock chip. */
function SkyDial({ fraction, night }: { fraction: number; night: boolean }) {
  // The body travels along an arc: dawn (6:00) on the left, dusk (20:00) on the right by day;
  // the moon takes the same path by night.
  const h = fraction * 24;
  const t = night ? ((h - 20 + 24) % 24) / 10 : (h - 6) / 14;
  const a = Math.PI * (1 - Math.min(Math.max(t, 0), 1));
  const cx = 14 + Math.cos(a) * 10;
  const cy = 17 - Math.sin(a) * 10;
  return (
    <svg class="clock__dial" viewBox="0 0 28 20" width="34" height="24" aria-hidden="true">
      <path
        d="M2 17 A12 12 0 0 1 26 17"
        fill="none"
        stroke="rgb(255 244 226 / 0.25)"
        stroke-width="1.4"
        stroke-dasharray="2 2.4"
      />
      <line
        x1="1"
        y1="17.5"
        x2="27"
        y2="17.5"
        stroke="rgb(255 244 226 / 0.35)"
        stroke-width="1.2"
      />
      {night ? (
        <g transform={`translate(${cx} ${cy})`}>
          <circle r="3.6" fill="#f3ead2" />
          <circle cx="1.6" cy="-1.2" r="3.1" fill="#2b1810" />
        </g>
      ) : (
        <g transform={`translate(${cx} ${cy})`}>
          <circle r="3.4" fill="#ffc24d" />
          {Array.from({ length: 8 }, (_, i) => {
            const r = (i * Math.PI) / 4;
            return (
              <line
                key={i}
                x1={Math.cos(r) * 4.6}
                y1={Math.sin(r) * 4.6}
                x2={Math.cos(r) * 6}
                y2={Math.sin(r) * 6}
                stroke="#ffc24d"
                stroke-width="1.2"
                stroke-linecap="round"
              />
            );
          })}
        </g>
      )}
    </svg>
  );
}

/** Day number and time of day. */
export function ClockChip({ clock }: { clock: ClockView }) {
  return (
    <div
      class={`clock ${clock.night ? 'clock--night' : ''}`}
      aria-label={`Day ${clock.day}, ${clock.time}`}
    >
      <SkyDial fraction={clock.fraction} night={clock.night} />
      <span class="clock__text">
        <b>Day {clock.day}</b>
        <span>{clock.time}</span>
      </span>
    </div>
  );
}

/** A small moon for the Sleep action. */
export function MoonIcon({ size = 46 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <circle cx="24" cy="24" r="15" fill="#f3ead2" />
      <circle cx="31" cy="18" r="13" fill="#5b3a26" />
      <circle cx="14" cy="11" r="1.6" fill="#fff4d6" />
      <circle cx="38" cy="36" r="1.2" fill="#fff4d6" />
      <circle cx="9" cy="33" r="1" fill="#fff4d6" />
    </svg>
  );
}
