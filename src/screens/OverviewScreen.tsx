import { useSearchParams } from "react-router";
import { PeriodChart } from "../components/PeriodChart";
import { StatsGrid } from "../components/StatsGrid";
import { listBlocks } from "../db/blocks";
import { tauriDatabase as db } from "../db/database";
import { listAllRuns } from "../db/runs";
import { addDays, formatDay, formatPeriod, today } from "../lib/dates";
import { formatKm, formatTime } from "../lib/format";
import { getPeriods, getStats, type Stats } from "../lib/stats";
import { useData } from "../useData";

type Measure = {
  name: string;
  kind: "bars" | "line";
  value: (stats: Stats) => number | null;
  format: (value: number) => string;
  isReversed?: boolean;
};
const MEASURES: Measure[] = [
  { name: "Distance", kind: "bars", value: (stats) => stats.distance, format: (value) => `${formatKm(value, 0)} km` },
  { name: "Time", kind: "bars", value: (stats) => stats.duration, format: (value) => `${(value / 3600).toFixed(1)} h` },
  { name: "Pace", kind: "line", value: (stats) => stats.pace, format: (value) => `${formatTime(value)} /km`, isReversed: true },
  { name: "Heart rate", kind: "line", value: (stats) => stats.heartRate, format: (value) => `${Math.round(value)} bpm` },
  { name: "Effort", kind: "line", value: (stats) => stats.effort, format: (value) => `${value.toFixed(1)} / 10` },
];

export function OverviewScreen() {
  // Everything selected is part of the address, so it is still there when coming back
  const [search, setSearch] = useSearchParams();
  const { data, error } = useData(
    "overview",
    async () => ({ blocks: await listBlocks(db), runs: await listAllRuns(db) }),
    { showLast: true },
  );
  const from = search.get("from") ?? addDays(today(), -27);
  const to = search.get("to") ?? today();
  const measure = MEASURES.find(({ name }) => name === search.get("measure")) ?? MEASURES[0];
  const change = (values: Record<string, string>) =>
    setSearch({ from, to, measure: measure.name, ...values }, { replace: true });

  if (error) return <p className="message">{error}</p>;
  if (!data) return null;

  const presets = [
    { name: "4 weeks", from: addDays(today(), -27) },
    { name: "12 weeks", from: addDays(today(), -83) },
    { name: "This year", from: `${today().slice(0, 4)}-01-01` },
    { name: "All", from: data.runs[0]?.localDate ?? today() },
  ];
  const block = data.blocks.find(({ startDate, endDate }) => startDate === from && endDate === to);
  const isValid = from <= to;
  const { isWeekly, periods } = getPeriods(from, isValid ? to : from);
  const past = periods.filter((period) => period.from <= today());
  const points = past.map((period) => ({
    label: isWeekly
      ? formatPeriod(period.from, period.to).replace(/ \d{4}$/, "")
      : formatDay(period.from, { month: "short", year: "numeric" }),
    value: measure.value(getStats(data.runs, period.from, period.to, today())),
  }));

  return (
    <main>
      <header><h1>Overview</h1></header>
      <div className="columns two">
        <label>
          From
          <input type="date" value={from} onChange={({ target }) => target.value && change({ from: target.value })} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={({ target }) => target.value && change({ to: target.value })} />
        </label>
      </div>
      <div className="chips">
        {presets.map((preset) => (
          <button
            key={preset.name}
            aria-pressed={from === preset.from && to === today()}
            onClick={() => change({ from: preset.from, to: today() })}
          >
            {preset.name}
          </button>
        ))}
      </div>
      <select
        aria-label="Training block"
        value={block?.id ?? ""}
        onChange={({ target }) => {
          const chosen = data.blocks.find(({ id }) => id === target.value);
          if (chosen) change({ from: chosen.startDate, to: chosen.endDate });
        }}
      >
        <option value="">Choose a training block…</option>
        {data.blocks.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
      </select>

      {isValid ? (
        <>
          <div className="space" />
          <StatsGrid stats={getStats(data.runs, from, to, today())} />
          <h2>Per {isWeekly ? "week" : "month"}</h2>
          <div className="chips">
            {MEASURES.map(({ name }) => (
              <button key={name} aria-pressed={name === measure.name} onClick={() => change({ measure: name })}>{name}</button>
            ))}
          </div>
          {points.length > 0 ? (
            <PeriodChart key={`${from} ${to}`} points={points} {...measure} />
          ) : (
            <p className="empty">This period has not started yet</p>
          )}
        </>
      ) : (
        <p className="message">The end must be after the start</p>
      )}
    </main>
  );
}
