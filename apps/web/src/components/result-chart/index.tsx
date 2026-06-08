import styles from './styles.module.css';

export interface ChartTick {
  t: number;       // second
  wpm: number;
  rawWpm: number;
  errors: number;  // cumulative count of errors at this second
}

interface Props {
  ticks: ChartTick[];
  /** Show the FIG-style caption. Defaults to true. */
  caption?: boolean;
}

const W = 640;
const H = 200;
const PAD_L = 36;
const PAD_R = 16;
const PAD_T = 12;
const PAD_B = 28;
const INNER_W = W - PAD_L - PAD_R;
const INNER_H = H - PAD_T - PAD_B;

export function ResultChart({ ticks, caption = true }: Props) {
  // Empty state: brief, dim
  if (ticks.length < 2) {
    return (
      <div className={styles.empty}>
        Not enough data for a graph. Type for a few more seconds.
      </div>
    );
  }

  const totalSec = Math.max(...ticks.map((t) => t.t));
  const yMaxRaw = Math.max(60, ...ticks.map((t) => Math.max(t.wpm, t.rawWpm)));
  // Round y-max up to a friendly tick (next multiple of 30)
  const yMax = Math.ceil(yMaxRaw / 30) * 30;

  const x = (sec: number) => PAD_L + (sec / Math.max(totalSec, 1)) * INNER_W;
  const y = (v: number) => PAD_T + INNER_H - (v / yMax) * INNER_H;

  const path = (key: 'wpm' | 'rawWpm') =>
    ticks
      .map(
        (tk, i) =>
          `${i === 0 ? 'M' : 'L'} ${x(tk.t).toFixed(1)} ${y(tk[key]).toFixed(1)}`,
      )
      .join(' ');

  // Error markers: place on second boundaries where errors count increased.
  const errorPoints: ChartTick[] = [];
  let prevErrors = 0;
  ticks.forEach((tk) => {
    if (tk.errors > prevErrors) errorPoints.push(tk);
    prevErrors = tk.errors;
  });

  // Y axis tick values (5 evenly spaced)
  const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];
  // X axis ticks
  const xTickStep = Math.max(1, Math.round(totalSec / 6));
  const xTicks: number[] = [];
  for (let s = 0; s <= totalSec; s += xTickStep) xTicks.push(s);
  if (xTicks[xTicks.length - 1] !== totalSec) xTicks.push(totalSec);

  return (
    <figure className={styles.figure}>
      {caption && (
        <figcaption className={styles.caption}>
          <span>WPM OVER TIME</span>
          <span className={styles.legend}>
            <span className={styles.swatchSolid} /> wpm
            <span className={styles.swatchDashed} /> raw
            <span className={styles.swatchDot} /> error
          </span>
        </figcaption>
      )}

      <svg
        className={styles.svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="WPM over time"
      >
        {/* gridlines */}
        {yTicks.map((v) => (
          <line
            key={v}
            x1={PAD_L}
            x2={W - PAD_R}
            y1={y(v)}
            y2={y(v)}
            className={styles.grid}
          />
        ))}

        {/* y labels */}
        {yTicks.map((v) => (
          <text
            key={v}
            x={PAD_L - 8}
            y={y(v) + 3}
            className={styles.tick}
            textAnchor="end"
          >
            {Math.round(v)}
          </text>
        ))}

        {/* x labels */}
        {xTicks.map((s) => (
          <text
            key={s}
            x={x(s)}
            y={H - 8}
            className={styles.tick}
            textAnchor="middle"
          >
            {s}s
          </text>
        ))}

        {/* axes */}
        <line x1={PAD_L} x2={PAD_L} y1={PAD_T} y2={H - PAD_B} className={styles.axis} />
        <line x1={PAD_L} x2={W - PAD_R} y1={H - PAD_B} y2={H - PAD_B} className={styles.axis} />

        {/* raw wpm dashed */}
        <path d={path('rawWpm')} className={styles.rawLine} />

        {/* wpm solid */}
        <path d={path('wpm')} className={styles.wpmLine} />

        {/* error markers */}
        {errorPoints.map((p) => (
          <circle
            key={p.t}
            cx={x(p.t)}
            cy={y(p.wpm)}
            r={4}
            className={styles.errorDot}
          />
        ))}
      </svg>
    </figure>
  );
}
