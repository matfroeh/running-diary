import type { Stats } from "../lib/stats";
import { formatKm, formatTime } from "../lib/format";

export type Fact = [name: string, value: string | number | false | null];

/** Small table of names and values. Empty values are left out. */
export function Facts({ facts }: { facts: Fact[] }) {
  const visible = facts.filter(([, value]) => value);
  if (!visible.length) return null;
  return (
    <dl>
      {visible.map(([name, value]) => (
        <div key={`${name}${value}`}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const hours = (seconds: number) => `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;

export const StatsGrid = ({ stats }: { stats: Stats }) => (
  <Facts
    facts={[
      ["Distance", `${formatKm(stats.distance, 0)} km`],
      ["Per week", stats.weeklyDistance !== null && `${formatKm(stats.weeklyDistance)} km`],
      ["Runs", String(stats.runs)],
      ["Time", hours(stats.duration)],
      ["Per week", stats.weeklyDuration !== null && hours(stats.weeklyDuration)],
      ["Longest", stats.longest > 0 && `${formatKm(stats.longest)} km`],
      ["Pace", stats.pace !== null && `${formatTime(stats.pace)} /km`],
      ["Heart rate", stats.heartRate && Math.round(stats.heartRate)],
      ["Effort", stats.effort && `${stats.effort.toFixed(1)} / 10`],
    ]}
  />
);
