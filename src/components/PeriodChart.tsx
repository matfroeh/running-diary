import { useState } from "react";

export type ChartPoint = { label: string; value: number | null };

type Props = {
  points: ChartPoint[];
  format: (value: number) => string;
  /** "bars" start at zero, for amounts. "line" shows changes, for averages. */
  kind: "bars" | "line";
  /** Puts small values at the top, as a low pace is a fast one. */
  isReversed?: boolean;
};

const WIDTH = 340;
const HEIGHT = 170;
const LEFT = 40;
const TOP = 10;
const BOTTOM = 22;
const PLOT = HEIGHT - TOP - BOTTOM;

/** One measure over time. Tapping a week or month shows its value above the chart. */
export function PeriodChart({ points, format, kind, isReversed }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const values = points.flatMap(({ value }) => (value === null ? [] : [value]));
  if (!values.some((value) => value > 0)) return <p className="empty">No data in this period</p>;

  const max = Math.max(...values);
  const min = kind === "bars" ? 0 : Math.min(...values);
  const step = (WIDTH - LEFT) / points.length;
  const x = (i: number) => LEFT + step * (i + 0.5);
  const y = (value: number) => {
    const share = max === min ? 0.5 : (value - min) / (max - min);
    return TOP + PLOT * (isReversed ? share : 1 - share);
  };
  const barWidth = Math.min(24, Math.max(2, step - 2));

  // The last period with data is shown until another one is tapped
  const shown = selected ?? points.findLastIndex(({ value }) => value !== null && value > 0);
  const point = points[shown];
  const line = points.map(({ value }, i) => (value === null ? "" : `${i && points[i - 1].value !== null ? "L" : "M"}${x(i)} ${y(value)}`)).join("");

  return (
    <figure>
      <figcaption>
        <strong>{point.value === null ? "–" : format(point.value)}</strong> {point.label}
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Chart, the values are in the table below">
        {(max === min ? [max] : [max, (max + min) / 2, min]).map((value) => (
          <g key={value}>
            <line className="grid" x1={LEFT} x2={WIDTH} y1={y(value)} y2={y(value)} />
            <text x={LEFT - 6} y={y(value) + 4} textAnchor="end">{kind === "bars" && value === 0 ? "0" : format(value).replace(/ .*/, "")}</text>
          </g>
        ))}
        {kind === "line" && <path className="line" d={line} />}
        {points.map(({ value }, i) =>
          value === null ? null : kind === "bars" ? (
            value > 0 && (
              <path
                key={i}
                className={i === shown ? "mark shown" : "mark"}
                d={bar(x(i) - barWidth / 2, y(value), barWidth, TOP + PLOT)}
              />
            )
          ) : (
            <circle key={i} className={i === shown ? "mark shown" : "mark"} cx={x(i)} cy={y(value)} r={i === shown ? 5 : Math.min(4, step / 3)} />
          ),
        )}
        <text x={LEFT} y={HEIGHT - 4}>{points[0].label.split(" – ")[0]}</text>
        {points.length > 1 && <text x={WIDTH} y={HEIGHT - 4} textAnchor="end">{points.at(-1)!.label.split(" – ").at(-1)}</text>}
        {points.map(({ label }, i) => (
          <rect key={label} className="target" x={LEFT + step * i} y={0} width={step} height={HEIGHT} onClick={() => setSelected(i)} onPointerEnter={() => setSelected(i)} />
        ))}
      </svg>
      <details>
        <summary>Table</summary>
        <table>
          <tbody>
            {points.map(({ label, value }) => (
              <tr key={label}><td>{label}</td><td>{value === null ? "–" : format(value)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Bar with rounded top corners. */
const bar = (x: number, y: number, width: number, bottom: number) => {
  const r = Math.min(4, width / 2, bottom - y);
  return `M${x} ${bottom}V${y + r}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}V${bottom}z`;
};
