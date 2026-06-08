import styles from './styles.module.css';

/* Static demo data shaped like a real test tick stream.
 * One point per second across a 60s test.
 */
const TICKS = [
  62, 71, 74, 79, 82, 85, 88, 87, 91, 93, 92, 95, 98, 101, 99, 102, 105, 104,
  108, 109, 107, 110, 113, 115, 112, 114, 117, 119, 118, 121, 123, 122, 120,
  124, 126, 125, 127, 129, 128, 130, 131, 129, 132, 134, 133, 135, 137, 136,
  138, 140, 139, 138, 141, 142, 140, 143, 145, 144, 146, 147,
];

const RAW = TICKS.map((v, i) => v + (i % 3 === 0 ? 8 : 5) + (i % 7 === 0 ? 6 : 0));

const ERRORS = [9, 23, 38, 51]; // seconds at which errors occurred

const W = 640;
const H = 220;
const PAD_L = 36;
const PAD_R = 16;
const PAD_T = 16;
const PAD_B = 28;

const innerW = W - PAD_L - PAD_R;
const innerH = H - PAD_T - PAD_B;

const yMax = 180;
const yMin = 0;

const x = (i: number) => PAD_L + (i / (TICKS.length - 1)) * innerW;
const y = (v: number) => PAD_T + innerH - ((v - yMin) / (yMax - yMin)) * innerH;

const path = (values: number[]) =>
  values.map((v, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');

export function ChartPreview() {
  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>
        <span>WPM OVER TIME</span>
        <span className={styles.legend}>
          <span className={styles.swatchSolid} /> wpm
          <span className={styles.swatchDashed} /> raw
          <span className={styles.swatchDot} /> error
        </span>
      </figcaption>

      <svg
        className={styles.svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="WPM over time, demo data"
      >
        {/* gridlines */}
        {[0, 45, 90, 135, 180].map((v) => (
          <line
            key={v}
            x1={PAD_L}
            x2={W - PAD_R}
            y1={y(v)}
            y2={y(v)}
            className={styles.grid}
          />
        ))}

        {/* y ticks */}
        {[0, 45, 90, 135, 180].map((v) => (
          <text key={v} x={PAD_L - 8} y={y(v) + 3} className={styles.tick} textAnchor="end">
            {v}
          </text>
        ))}

        {/* x ticks (every 10s) */}
        {[0, 10, 20, 30, 40, 50, 59].map((i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 8}
            className={styles.tick}
            textAnchor="middle"
          >
            {i}s
          </text>
        ))}

        {/* axes */}
        <line x1={PAD_L} x2={PAD_L} y1={PAD_T} y2={H - PAD_B} className={styles.axis} />
        <line x1={PAD_L} x2={W - PAD_R} y1={H - PAD_B} y2={H - PAD_B} className={styles.axis} />

        {/* raw wpm (dashed) */}
        <path d={path(RAW)} className={styles.rawLine} />

        {/* wpm (solid) */}
        <path d={path(TICKS)} className={styles.wpmLine} />

        {/* error dots */}
        {ERRORS.map((i) => (
          <circle key={i} cx={x(i)} cy={y(TICKS[i])} r={4} className={styles.errorDot} />
        ))}
      </svg>
    </figure>
  );
}
